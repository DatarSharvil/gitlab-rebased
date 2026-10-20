import type { z } from 'zod';
import { theYear } from '~/shared/years';
import { CONNECTION_PAGE, type Connection, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import { MERGE_REQUEST } from '../publishability/privacy';
import { askedByProject, BY_IID, MERGE_REQUEST_BATCH, type ProjectQuery } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import { MERGE_REQUESTS, type mergeRequestsSchema } from './merge_request_bucketing';
import type {
  ActivityLeg,
  DiffStats,
  FetchedMergeRequest,
  GitLabMRs,
  MergeRequest,
  MergeRequestActivity,
  MergeRequestActivityResponse,
  MergeRequestTrackingResponse,
} from './merge_request_fetch';
import {
  MERGE_REQUEST_ACTIVITY,
  mergeRequestActivityQuery,
  mergeRequestsQuery,
  mergeRequestTrackingQuery,
} from './merge_request_fetch';
import type { MergeRequestVariant } from './merge_request_variants';

export type Enriched = Map<string, Pick<MergeRequest, 'labels' | 'milestone' | 'notes' | 'commits' | 'pipelines'>>;

const keyOf = (mr: MergeRequest): string => `${mr.project.fullPath}!${mr.iid}`;

export class MergeRequestETLProcessor extends ETLProcessor<MergeRequest[], z.infer<typeof mergeRequestsSchema>> {
  readonly #variant: MergeRequestVariant;
  readonly #enriched: Enriched;

  constructor(options: ETLProcessorOptions & { variant: MergeRequestVariant; enriched: Enriched }) {
    super(options);
    this.#variant = options.variant;
    this.#enriched = options.enriched;
    this.gathers = options.variant.file;
  }

  readonly takes = ['probed_capabilities'] as const;

  readonly gathers: MergeRequestVariant['file'];

  protected async extract(): Promise<MergeRequest[]> {
    const { startDate, endDate } = theYear(this.config.year);

    const mergeRequests = await this.#fetchMergeRequests(startDate, endDate);
    this.logger.info(`Found ${mergeRequests.length} ${this.#variant.mrType} MRs`);

    await this.#enrich(mergeRequests.filter((mr) => !this.#enriched.has(keyOf(mr))));

    return mergeRequests.map((mr) => ({ ...mr, ...this.#enriched.get(keyOf(mr)) }));
  }

  async #fetchMergeRequests(startDate: string, endDate: string): Promise<MergeRequest[]> {
    const capabilities = this.take('probed_capabilities');
    const seen = new Set<string>();
    const mergeRequests: MergeRequest[] = [];

    const walk = this.client.walkConnection<GitLabMRs, FetchedMergeRequest>(
      mergeRequestsQuery(this.#variant, capabilities),
      { username: this.config.username, startDate, endDate },
      (response) => response.user[this.#variant.connection],
    );

    for await (const mr of walk) {
      // A cursor walk over a window that is still being written can repeat a node across pages.
      if (!seen.has(mr.id)) {
        seen.add(mr.id);
        const diffStats = capabilities.diffStats ? (mr.diffStats as DiffStats[]) : [];
        mergeRequests.push({ ...mr, diffStats });
      }
    }

    return mergeRequests;
  }

  async #enrich(mergeRequests: MergeRequest[]): Promise<void> {
    const verdicts = await this.classifier.classifyAll(MERGE_REQUEST, mergeRequests.map(MERGE_REQUESTS.facts));

    await Promise.all(
      [false, true].map((isPrivate) =>
        this.#fetchActivity(
          isPrivate,
          mergeRequests.filter((_, at) => verdicts[at].isPrivate === isPrivate),
        ),
      ),
    );
  }

  #activity(isPrivate: boolean): ProjectQuery<MergeRequest, MergeRequestActivityResponse, MergeRequestActivity> {
    return {
      atOnce: MERGE_REQUEST_BATCH,
      projectOf: (mr) => mr.project.fullPath,
      ask: (fullPath, iids) => ({
        query: mergeRequestActivityQuery,
        variables: { fullPath, iids, published: !isPrivate },
      }),
      read: ({ project }) => project?.mergeRequests.nodes,
      matchedBy: BY_IID,
      pageAfterATimeout: (fullPath, iid) => this.#pagedActivity(fullPath, isPrivate, iid),
    };
  }

  async #fetchActivity(isPrivate: boolean, records: MergeRequest[]): Promise<void> {
    const answered = await askedByProject(this.asking, this.#activity(isPrivate), records);

    await Promise.all(
      records.map(async (mr) => {
        const projectPath = mr.project.fullPath;
        const found = answered.has(mr) ? this.reachable(answered.get(mr)) : undefined;
        const complete = <TResponse, TNode>(
          first: Connection<TNode> | undefined,
          leg: ActivityLeg<TResponse, TNode>,
        ): Promise<TNode[]> =>
          first === undefined
            ? Promise.resolve([])
            : this.client.completeConnection(
                first,
                leg.query,
                { fullPath: projectPath, iid: mr.iid },
                leg.select,
                CONNECTION_PAGE,
              );

        this.#enriched.set(keyOf(mr), {
          labels: found?.labels,
          milestone: found?.milestone,
          notes: { nodes: await complete(found?.notes, MERGE_REQUEST_ACTIVITY.notes) },
          commits: { nodes: await complete(found?.commits, MERGE_REQUEST_ACTIVITY.commits) },
          pipelines: { nodes: await complete(found?.pipelines, MERGE_REQUEST_ACTIVITY.pipelines) },
        });
      }),
    );
  }

  async #pagedActivity(fullPath: string, isPrivate: boolean, iid: string): Promise<MergeRequestActivity> {
    const paged = async <TResponse, TNode>(leg: ActivityLeg<TResponse, TNode>): Promise<Connection<TNode>> =>
      wholeConnection(
        await this.client.drainConnection(leg.query, { fullPath, iid }, leg.select, PAGE_AFTER_A_TIMEOUT),
      );

    const tracked = await this.client.fetchGql<MergeRequestTrackingResponse>(mergeRequestTrackingQuery, {
      fullPath,
      iid,
      published: !isPrivate,
    });

    return {
      iid,
      ...tracked.project?.mergeRequest,
      notes: isPrivate ? undefined : await paged(MERGE_REQUEST_ACTIVITY.notes),
      commits: isPrivate ? undefined : await paged(MERGE_REQUEST_ACTIVITY.commits),
      pipelines: await paged(MERGE_REQUEST_ACTIVITY.pipelines),
    };
  }

  protected async transform(data: MergeRequest[]): Promise<z.infer<typeof mergeRequestsSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(data, MERGE_REQUESTS);

    return {
      publicMergeRequests: publicBucket,
      privateMergeRequests: privateBucket,
    };
  }
}
