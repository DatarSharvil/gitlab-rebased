import { z } from 'zod';
import { A_FIELD, count, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { theYear } from '~/shared/years';
import { CONNECTION_PAGE, type Connection, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import type { Bucketing } from '../publishability/buckets';
import { MERGE_REQUEST, type RecordFacts, type RecordKind, type Verdict } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { batchedByProject, inBatches, MERGE_REQUEST_BATCH } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions, type Gathers } from '../run/etl_processor';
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
import {
  getMergeRequestStatistics,
  mergeRequestAggregateStatisticsSchema,
  mergeRequestItemisedStatisticsSchema,
} from './merge_request_statistics';
import type { MergeRequestVariant } from './merge_request_variants';

// `satisfies` runs no excess-property check through a spread.
export const publicMergeRequestSchema = z
  .object({
    mrId: text(A_FIELD),
    projectId: text(A_FIELD),
    private: z.literal(false),
    projectVisibility: z.literal('public'),
    createdAt: text(A_FIELD),
    mergedAt: text(A_FIELD).nullable().optional(),
    ...mergeRequestAggregateStatisticsSchema.shape,
    ...mergeRequestItemisedStatisticsSchema.shape,
    milestone: text(UNBOUNDED_TEXT).optional().nullable(),
    iid: text(A_FIELD),
    mrType: z.union([z.literal('Reviewed'), z.literal('Authored'), z.literal('Assigned')]),
    projectGroupFullPath: text(A_FIELD).optional().nullable(),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
    projectName: text(A_FIELD),
    projectFullPath: text(A_FIELD),
    diffStats: listOf(
      z.object({
        additions: count,
        deletions: count,
        path: text(UNBOUNDED_TEXT),
      }),
    ),
    authorUsername: text(A_FIELD),
    reviewerUsernames: listOf(text(A_FIELD)),
    labels: listOf(text(A_FIELD)).optional().nullable(),
  })
  .strict();

export const privateMergeRequestSchema = z
  .object({
    mrId: text(A_FIELD),
    projectId: text(A_FIELD),
    private: z.literal(true),
    createdAt: text(A_FIELD),
    mergedAt: text(A_FIELD).nullable().optional(),
    ...mergeRequestAggregateStatisticsSchema.shape,
    milestone: z.literal(PRIVATE_MILESTONE).nullable(),
  })
  .strict();

export const mergeRequestsSchema = z
  .object({
    publicMergeRequests: listOf(publicMergeRequestSchema),
    privateMergeRequests: listOf(privateMergeRequestSchema),
  })
  .strict();

const sharedFields = (mr: MergeRequest) => ({
  createdAt: mr.createdAt,
  mergedAt: mr.mergedAt,
  mrId: mr.id,
  projectId: mr.project.id,
});

const verdictFacts = (mr: MergeRequest): RecordFacts => ({
  // A merge request carries no confidentiality flag of its own.
  confidential: false,
  projectPath: mr.project.fullPath,
  projectId: mr.project.id,
  groupRef: mr.project.group?.fullPath,
});

interface ActivityBatch {
  projectPath: string;
  isPrivate: boolean;
  records: MergeRequest[];
}

export class MergeRequestETLProcessor extends ETLProcessor<
  { mergeRequests: MergeRequest[]; additionalInfo: Map<string, AdditionalMRInfo> },
  z.infer<typeof mergeRequestsSchema>
> {
  readonly #variant: MergeRequestVariant;

  constructor(options: ETLProcessorOptions & { variant: MergeRequestVariant }) {
    super(options);
    this.#variant = options.variant;
    this.gathers = { set: options.variant.file, schema: mergeRequestsSchema };
  }

  readonly takes = ['run_capabilities'] as const;

  readonly gathers: Gathers;

  readonly #reached = new Map<string, Promise<Verdict>>();

  protected override verdict(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
    const key = JSON.stringify([kind.noun, Object.entries(facts).sort()]);
    const reached = this.#reached.get(key) ?? super.verdict(kind, facts);
    this.#reached.set(key, reached);
    return reached;
  }

  protected async extract(): Promise<{ mergeRequests: MergeRequest[]; additionalInfo: Map<string, AdditionalMRInfo> }> {
    const { startDate, endDate } = theYear(this.config.year);

    const mergeRequests = await this.#fetchMergeRequests(startDate, endDate);
    this.logger.info(`Found ${mergeRequests.length} ${this.#variant.mrType} MRs`);

    const additionalInfo = await this.#fetchAdditionalInfo(mergeRequests);
    await this.#attachActivity(mergeRequests);

    return { mergeRequests, additionalInfo };
  }

  async #fetchMergeRequests(startDate: string, endDate: string): Promise<MergeRequest[]> {
    const capabilities = this.take('run_capabilities');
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
    const additionalInfo = new Map<string, AdditionalMRInfo>();
    await Promise.all(
      batchedByProject(mergeRequests, (mr) => mr.project.fullPath, LABEL_BATCH).map(
        async ({ projectFullPath, batch }) => {
          const answers = await this.client.askInHalves(batch, async (part) => {
            const response = await this.client.fetchGql<AdditionalMRInfoResponse>(additionalMRInfoQuery, {
              fullPath: projectFullPath,
              iids: part.map((mr) => mr.iid),
            });
            return this.reachable(response.project)?.mergeRequests.nodes ?? [];
          });

          for (const node of answers.flat()) {
            additionalInfo.set(`${projectFullPath}:${node.iid}`, {
              labels: node.labels,
              milestone: node.milestone,
            });
          }
        },
      ),
    );

    return additionalInfo;
  }

  async #attachActivity(mergeRequests: MergeRequest[]): Promise<void> {
    await this.projectInfoClient.prefetchProjectsByProjectId(mergeRequests.map((mr) => mr.project.id));
    const classified = await Promise.all(
      mergeRequests.map(async (mr) => ({ mr, ...(await this.verdict(MERGE_REQUEST, verdictFacts(mr))) })),
    );

    const grouped = new Map<string, ActivityBatch>();
    for (const { mr, isPrivate } of classified) {
      const projectPath = mr.project.fullPath;
      const key = `${isPrivate} ${projectPath}`;
      const group = grouped.get(key) ?? { projectPath, isPrivate, records: [] };
      group.records.push(mr);
      grouped.set(key, group);
    }

    await Promise.all(
      [...grouped.values()].flatMap(({ projectPath, isPrivate, records }) =>
        inBatches(records, MERGE_REQUEST_BATCH).map((batch) =>
          this.#fetchActivity({ projectPath, isPrivate, records: batch }),
        ),
      ),
    );
  }

  async #fetchActivity({ projectPath, isPrivate, records }: ActivityBatch): Promise<void> {
    this.logger.safe(`Fetching comments, commits and pipelines for ${records.length} MRs in ${projectPath}`);

    const answers = await this.client.askInHalves(
      records,
      async (part) => {
        const response = await this.client.fetchGql<MergeRequestActivityResponse>(mergeRequestActivityQuery, {
          fullPath: projectPath,
          iids: part.map((mr) => mr.iid),
          withNotes: !isPrivate,
          withCommits: !isPrivate,
        });
        return this.reachable(response.project)?.mergeRequests.nodes;
      },
      async (mr) => [await this.#pagedActivity(projectPath, isPrivate, mr)],
    );
    const reached = answers.every((nodes) => nodes !== undefined);
    const answered = new Map(answers.flatMap((nodes) => nodes ?? []).map((node) => [node.iid, node]));

    await Promise.all(
      records.map(async (mr) => {
        const found = reached ? this.reachable(answered.get(mr.iid)) : undefined;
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

  async #pagedActivity(projectPath: string, isPrivate: boolean, mr: MergeRequest): Promise<MergeRequestActivity> {
    const paged = async <TResponse, TNode>(leg: ActivityLeg<TResponse, TNode>): Promise<Connection<TNode>> =>
      wholeConnection(
        await this.client.drainConnection(
          leg.query,
          { fullPath: projectPath, iid: mr.iid },
          leg.select,
          PAGE_AFTER_A_TIMEOUT,
        ),
      );

    return {
      iid: mr.iid,
      notes: isPrivate ? undefined : await paged(MERGE_REQUEST_ACTIVITY.notes),
      commits: isPrivate ? undefined : await paged(MERGE_REQUEST_ACTIVITY.commits),
      pipelines: await paged(MERGE_REQUEST_ACTIVITY.pipelines),
    };
  }

  #bucketing(
    additionalInfo: Map<string, AdditionalMRInfo>,
  ): Bucketing<MergeRequest, z.infer<typeof publicMergeRequestSchema>, z.infer<typeof privateMergeRequestSchema>> {
    const infoFor = (mr: MergeRequest) => additionalInfo.get(`${mr.project.fullPath}:${mr.iid}`);

    return {
      kind: MERGE_REQUEST,
      facts: verdictFacts,
      subject: (mr, ref) => `MR ${ref(mr.project.fullPath)}!${mr.iid}`,
      publish: (mr) => {
        if (mr.project.visibility !== 'public') return null;
        const stats = getMergeRequestStatistics(mr);
        const info = infoFor(mr);

        return {
          ...sharedFields(mr),
          ...stats.aggregate,
          ...stats.itemised,
          private: false,
          projectVisibility: mr.project.visibility,
          iid: mr.iid,
          mrType: this.#variant.mrType,
          projectGroupFullPath: mr.project.group?.fullPath,
          authorUsername: mr.author.username,
          diffStats: mr.diffStats,
          projectName: mr.project.name,
          projectFullPath: mr.project.fullPath,
          title: mr.title,
          webUrl: mr.webUrl,
          reviewerUsernames: mr.reviewers.nodes.map((reviewer) => reviewer.username),
          labels: info?.labels.nodes.map((label) => label.title),
          milestone: info?.milestone?.title,
        };
      },
      redact: (mr) => ({
        ...sharedFields(mr),
        ...getMergeRequestStatistics(mr).aggregate,
        private: true,
        milestone: infoFor(mr)?.milestone ? PRIVATE_MILESTONE : null,
      }),
    };
  }

  protected async transform(data: {
    mergeRequests: MergeRequest[];
    additionalInfo: Map<string, AdditionalMRInfo>;
  }): Promise<z.infer<typeof mergeRequestsSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(
      data.mergeRequests,
      this.#bucketing(data.additionalInfo),
    );

    return {
      publicMergeRequests: publicBucket,
      privateMergeRequests: privateBucket,
    };
  }
}
