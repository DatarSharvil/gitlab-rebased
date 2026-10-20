import type { z } from 'zod';
import { theYear } from '~/shared/years';
import { CONNECTION_PAGE, type Connection, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import { MERGE_REQUEST } from '../publishability/privacy';
import { askedByProject, BY_IID, MERGE_REQUEST_BATCH, type ProjectQuery } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import { MERGE_REQUESTS, type MergeRequestWithInfo, type mergeRequestsSchema } from './merge_request_bucketing';
import type {
  ActivityLeg,
  AdditionalMRInfo,
  AdditionalMRInfoResponse,
  DiffStats,
  FetchedMergeRequest,
  GitLabMRs,
  MergeRequest,
  MergeRequestActivity,
  MergeRequestActivityResponse,
} from './merge_request_fetch';
import {
  additionalMRInfoQuery,
  LABEL_BATCH,
  MERGE_REQUEST_ACTIVITY,
  mergeRequestActivityQuery,
  mergeRequestsQuery,
} from './merge_request_fetch';
import type { MergeRequestVariant } from './merge_request_variants';

const ADDITIONAL_INFO: ProjectQuery<MergeRequest, AdditionalMRInfoResponse, AdditionalMRInfo & { iid: string }> = {
  atOnce: LABEL_BATCH,
  projectOf: (mr) => mr.project.fullPath,
  ask: (fullPath, iids) => ({ query: additionalMRInfoQuery, variables: { fullPath, iids } }),
  read: ({ project }) => project?.mergeRequests.nodes,
  matchedBy: BY_IID,
};

export class MergeRequestETLProcessor extends ETLProcessor<
  MergeRequestWithInfo[],
  z.infer<typeof mergeRequestsSchema>
> {
  readonly #variant: MergeRequestVariant;

  constructor(options: ETLProcessorOptions & { variant: MergeRequestVariant }) {
    super(options);
    this.#variant = options.variant;
    this.gathers = options.variant.file;
  }

  readonly takes = ['probed_capabilities'] as const;

  readonly gathers: MergeRequestVariant['file'];

  protected async extract(): Promise<MergeRequestWithInfo[]> {
    const { startDate, endDate } = theYear(this.config.year);

    const mergeRequests = await this.#fetchMergeRequests(startDate, endDate);
    this.logger.info(`Found ${mergeRequests.length} ${this.#variant.mrType} MRs`);

    const additionalInfo = await this.#fetchAdditionalInfo(mergeRequests);
    await this.#attachActivity(mergeRequests);

    return mergeRequests.map((mr) => ({ ...mr, info: additionalInfo.get(`${mr.project.fullPath}:${mr.iid}`) }));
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

  async #fetchAdditionalInfo(mergeRequests: MergeRequest[]): Promise<Map<string, AdditionalMRInfo>> {
    const answered = await askedByProject(this.asking, ADDITIONAL_INFO, mergeRequests);

    const additionalInfo = new Map<string, AdditionalMRInfo>();
    for (const [mr, node] of answered) {
      if (node !== undefined) {
        additionalInfo.set(`${mr.project.fullPath}:${node.iid}`, { labels: node.labels, milestone: node.milestone });
      }
    }
    return additionalInfo;
  }

  async #attachActivity(mergeRequests: MergeRequest[]): Promise<void> {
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
        variables: { fullPath, iids, withNotes: !isPrivate, withCommits: !isPrivate },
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

        mr.notes = { nodes: await complete(found?.notes, MERGE_REQUEST_ACTIVITY.notes) };
        mr.commits = { nodes: await complete(found?.commits, MERGE_REQUEST_ACTIVITY.commits) };
        mr.pipelines = { nodes: await complete(found?.pipelines, MERGE_REQUEST_ACTIVITY.pipelines) };
      }),
    );
  }

  async #pagedActivity(fullPath: string, isPrivate: boolean, iid: string): Promise<MergeRequestActivity> {
    const paged = async <TResponse, TNode>(leg: ActivityLeg<TResponse, TNode>): Promise<Connection<TNode>> =>
      wholeConnection(
        await this.client.drainConnection(leg.query, { fullPath, iid }, leg.select, PAGE_AFTER_A_TIMEOUT),
      );

    return {
      iid,
      notes: isPrivate ? undefined : await paged(MERGE_REQUEST_ACTIVITY.notes),
      commits: isPrivate ? undefined : await paged(MERGE_REQUEST_ACTIVITY.commits),
      pipelines: await paged(MERGE_REQUEST_ACTIVITY.pipelines),
    };
  }

  protected async transform(data: MergeRequestWithInfo[]): Promise<z.infer<typeof mergeRequestsSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(data, MERGE_REQUESTS);

    return {
      publicMergeRequests: publicBucket,
      privateMergeRequests: privateBucket,
    };
  }
}
