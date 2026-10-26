import type { z } from 'zod';
import { CONNECTION_PAGE, type Connection, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import { MERGE_REQUEST } from '../publishability/privacy';
import { askedByProject, BY_IID, byMonth, MERGE_REQUEST_BATCH, type ProjectQuery, timesOf } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import {
  MERGE_REQUESTS,
  type mergeRequestsSchema,
  REVIEWED_MERGE_REQUESTS,
  type ReviewedMergeRequest,
} from './merge_request_bucketing';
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
import { type MergeRequestVariant, REVIEWED_MRS } from './merge_request_variants';

export type Enriched = Map<string, Pick<MergeRequest, 'labels' | 'milestone' | 'notes' | 'commits' | 'pipelines'>>;

export type Approvals = Map<string, string>;

const keyOf = (mr: MergeRequest): string => `${mr.project.fullPath}!${mr.iid}`;

export class MergeRequestETLProcessor extends ETLProcessor<MergeRequest[], z.infer<typeof mergeRequestsSchema>> {
  readonly #variant: MergeRequestVariant;
  readonly #enriched: Enriched;
  readonly #approvals: Approvals | undefined;

  constructor(
    options: ETLProcessorOptions & { variant: MergeRequestVariant; enriched: Enriched; approvals?: Approvals },
  ) {
    super(options);
    this.#variant = options.variant;
    this.#enriched = options.enriched;
    this.#approvals = options.approvals;
    this.gathers = options.variant.file;
    this.takes = options.variant.takes;
  }

  readonly takes: MergeRequestVariant['takes'];

  readonly gathers: MergeRequestVariant['file'];

  protected async extract(): Promise<MergeRequest[]> {
    const mergeRequests = await this.#fetchMergeRequests();
    this.logger.info(`Found ${mergeRequests.length} ${this.#variant.mrType} MRs`);

    await this.#enrich(mergeRequests.filter((mr) => !this.#enriched.has(keyOf(mr))));

    return mergeRequests.map((mr) => ({ ...mr, ...this.#enriched.get(keyOf(mr)) }));
  }

  #approved(mr: MergeRequest): ReviewedMergeRequest {
    if (this.#approvals === undefined) return mr;
    const approvedAt = mr.author.username === this.config.username ? null : (this.#approvals.get(mr.id) ?? null);
    return { ...mr, approvedAt };
  }

  async #fetchMergeRequests(): Promise<MergeRequest[]> {
    const capabilities = this.take('probed_capabilities');

    const fetched = await byMonth<FetchedMergeRequest>(this.config.year, (month, budget) =>
      this.client.drainConnection<GitLabMRs, FetchedMergeRequest>(
        mergeRequestsQuery(this.#variant, capabilities),
        { username: this.config.username, ...timesOf(month) },
        (response) => response.user[this.#variant.connection],
        CONNECTION_PAGE,
        budget,
      ),
    );

    return this.upToAList(fetched).map((mr) => ({
      ...mr,
      diffStats: capabilities.diffStats ? (mr.diffStats as DiffStats[]) : [],
    }));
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
      read: ({ project }) =>
        project?.mergeRequests.nodes.map((mr) => (project.jobs ? mr : { ...mr, pipelines: undefined })),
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
          first: Connection<TNode> | null | undefined,
          leg: ActivityLeg<TResponse, TNode>,
        ): Promise<TNode[]> =>
          this.client.completeConnection(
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
          pipelines:
            found?.pipelines === undefined
              ? undefined
              : { nodes: await complete(found.pipelines, MERGE_REQUEST_ACTIVITY.pipelines) },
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
      pipelines: tracked.project?.jobs ? await paged(MERGE_REQUEST_ACTIVITY.pipelines) : undefined,
    };
  }

  protected async transform(data: MergeRequest[]): Promise<z.infer<typeof mergeRequestsSchema>> {
    const { publicBucket, privateBucket } =
      this.#variant === REVIEWED_MRS
        ? await this.buckets(
            data.map((mr) => this.#approved(mr)),
            REVIEWED_MERGE_REQUESTS,
          )
        : await this.buckets(data, MERGE_REQUESTS);

    return {
      publicMergeRequests: publicBucket,
      privateMergeRequests: privateBucket,
    };
  }
}
