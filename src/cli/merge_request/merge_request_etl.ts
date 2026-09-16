import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { inBatches } from '../batching';
import type { Connection } from '../client';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import type { Bucketing } from '../publishability/buckets';
import { MERGE_REQUEST, type RecordFacts, type RecordKind, type Verdict } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import type {
  ActivityLeg,
  AdditionalMRInfo,
  AdditionalMRInfoResponse,
  DiffStats,
  FetchedMergeRequest,
  GitLabMRs,
  MergeRequest,
  MergeRequestActivityResponse,
} from './merge_request_fetch';
import {
  additionalMRInfoQuery,
  LABEL_BATCH,
  MERGE_REQUEST_ACTIVITY,
  MERGE_REQUEST_BATCH,
  mergeRequestActivityQuery,
  mergeRequestsQuery,
} from './merge_request_fetch';
import {
  getMergeRequestStatistics,
  mergeRequestAggregateStatisticsSchema,
  mergeRequestItemisedStatisticsSchema,
} from './merge_request_statistics';
import type { MergeRequestVariant } from './merge_request_variants';

// `satisfies` runs no excess-property check through a spread, so the redacted-output test is what
// catches a key added here reaching a private merge request.
export const publicMergeRequestSchema = z
  .object({
    mrId: z.string(),
    projectId: z.string(),
    private: z.literal(false),
    // The raw fact behind the verdict, so a classifier that answers wrongly fails this parse.
    projectVisibility: z.literal('public'),
    createdAt: z.string(),
    mergedAt: z.string().nullable().optional(),
    ...mergeRequestAggregateStatisticsSchema.shape,
    ...mergeRequestItemisedStatisticsSchema.shape,
    milestone: z.string().optional().nullable(),
    // Not rendered: `network_graph_etl` takes these three back off the run, the last to decide whether
    // a graph node is private.
    iid: z.string(),
    mrType: z.union([z.literal('Reviewed'), z.literal('Authored'), z.literal('Assigned')]),
    projectGroupFullPath: z.string().optional().nullable(),
    title: z.string(),
    webUrl: httpUrlSchema,
    projectName: z.string(),
    projectFullPath: z.string(),
    // Not `.strict()` like the rest: emitted by value off the response, so the check would rest on
    // the server rather than on us.
    diffStats: z.array(
      z.object({
        additions: z.number(),
        deletions: z.number(),
        path: z.string(),
      }),
    ),
    authorUsername: z.string(),
    reviewerUsernames: z.array(z.string()),
    labels: z.array(z.string()).optional().nullable(),
  })
  .strict();

export const privateMergeRequestSchema = z
  .object({
    mrId: z.string(),
    projectId: z.string(),
    private: z.literal(true),
    createdAt: z.string(),
    mergedAt: z.string().nullable().optional(),
    ...mergeRequestAggregateStatisticsSchema.shape,
    milestone: z.literal(PRIVATE_MILESTONE).nullable(),
  })
  .strict();

export const mergeRequestsSchema = z
  .object({
    publicMergeRequests: z.array(publicMergeRequestSchema),
    privateMergeRequests: z.array(privateMergeRequestSchema),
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
  groupRef: mr.project.group?.fullPath,
});

/** Fixed across a request: the query names one project, and the `@include` flags are read off the disposition. */
interface ActivityBatch {
  projectPath: string;
  isPrivate: boolean;
  records: MergeRequest[];
}

export class MergeRequestETLProcessor extends ETLProcessor<
  { mergeRequests: MergeRequest[]; additionalInfo: Map<string, AdditionalMRInfo> },
  z.infer<typeof mergeRequestsSchema>
> {
  readonly #capabilities: RunCapabilities;
  readonly #variant: MergeRequestVariant;

  constructor(options: ETLProcessorOptions & { capabilities: RunCapabilities; variant: MergeRequestVariant }) {
    super(options);
    this.#capabilities = options.capabilities;
    this.#variant = options.variant;
  }

  protected getProcessorName(): string {
    return this.#variant.file;
  }

  readonly #reached = new Map<string, Promise<Verdict>>();

  /** The two asks must agree: a record the first withholds is not walked, so a public second ask publishes zero. */
  protected override verdict(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
    // Keyed off the whole of `facts`, so a fact added later cannot collide two records onto one verdict.
    const key = JSON.stringify([kind.noun, Object.entries(facts).sort()]);
    const reached = this.#reached.get(key) ?? super.verdict(kind, facts);
    this.#reached.set(key, reached);
    return reached;
  }

  protected getSchema(): z.ZodObject {
    return mergeRequestsSchema;
  }

  #groupMRsByProject(mrs: MergeRequest[]): Map<string, string[]> {
    const mrsByProject = new Map<string, string[]>();

    for (const mr of mrs) {
      const projectPath = mr.project.fullPath;
      if (!mrsByProject.has(projectPath)) {
        mrsByProject.set(projectPath, []);
      }
      const iids = mrsByProject.get(projectPath);
      if (iids) {
        iids.push(mr.iid);
      }
    }

    return mrsByProject;
  }

  protected async extract(): Promise<{ mergeRequests: MergeRequest[]; additionalInfo: Map<string, AdditionalMRInfo> }> {
    const { year } = this.config;
    const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)).toISOString();
    const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)).toISOString();

    const mergeRequests = await this.#fetchMergeRequests(startDate, endDate);
    this.logger.info(`Found ${mergeRequests.length} ${this.#variant.mrType} MRs`);

    const additionalInfo = await this.#fetchAdditionalInfo(mergeRequests);
    await this.#attachActivity(mergeRequests);

    return { mergeRequests, additionalInfo };
  }

  async #fetchMergeRequests(startDate: string, endDate: string): Promise<MergeRequest[]> {
    const seen = new Set<string>();
    const mergeRequests: MergeRequest[] = [];

    const walk = this.client.walkConnection<GitLabMRs, FetchedMergeRequest>(
      mergeRequestsQuery(this.#variant, this.#capabilities),
      { username: this.config.username, startDate, endDate },
      (response) => response.user[this.#variant.connection],
    );

    for await (const mr of walk) {
      // A cursor walk over a window that is still being written can repeat a node across pages.
      if (!seen.has(mr.id)) {
        seen.add(mr.id);
        // Keyed off the capability, not the value: `??` would turn a diff missing after we asked
        // for it into charts drawn to zero.
        const diffStats = this.#capabilities.diffStats ? (mr.diffStats as DiffStats[]) : [];
        mergeRequests.push({ ...mr, diffStats });
      }
    }

    return mergeRequests;
  }

  async #fetchAdditionalInfo(mergeRequests: MergeRequest[]): Promise<Map<string, AdditionalMRInfo>> {
    const additionalInfo = new Map<string, AdditionalMRInfo>();
    const batches: { projectPath: string; iids: string[] }[] = [];

    for (const [projectPath, iids] of this.#groupMRsByProject(mergeRequests)) {
      for (const batch of inBatches(iids, LABEL_BATCH)) {
        batches.push({ projectPath, iids: batch });
      }
    }

    await Promise.all(
      batches.map(async ({ projectPath, iids }) => {
        const response = await this.client.fetchGql<AdditionalMRInfoResponse>(additionalMRInfoQuery, {
          fullPath: projectPath,
          iids,
        });

        for (const node of this.reachable(response.project)?.mergeRequests.nodes ?? []) {
          additionalInfo.set(`${projectPath}:${node.iid}`, {
            labels: node.labels,
            milestone: node.milestone,
          });
        }
      }),
    );

    return additionalInfo;
  }

  async #attachActivity(mergeRequests: MergeRequest[]): Promise<void> {
    // The verdict is reached first: it is what the selection narrows on, and so which batch a record belongs to.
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

    // All or nothing: a part that fails takes the batch with it, rather than publishing a figure half-measured.
    const response = await this.client.fetchGql<MergeRequestActivityResponse>(mergeRequestActivityQuery, {
      fullPath: projectPath,
      iids: records.map((mr) => mr.iid),
      withNotes: !isPrivate,
      withCommits: !isPrivate,
      withPipelines: true,
    });
    const project = this.reachable(response.project);
    const answered = new Map((project?.mergeRequests.nodes ?? []).map((node) => [node.iid, node]));

    await Promise.all(
      records.map(async (mr) => {
        // Already counted for every record on it; a record the project answered without is one refusal of its own.
        const found = project === undefined ? undefined : this.reachable(answered.get(mr.iid));
        // A connection the batch did not select is absent rather than empty: no page to walk on from.
        const complete = <TResponse, TNode>(
          first: Connection<TNode> | undefined,
          leg: ActivityLeg<TResponse, TNode>,
        ): Promise<TNode[]> =>
          first === undefined
            ? Promise.resolve([])
            : this.client.completeConnection(first, leg.query, { fullPath: projectPath, iid: mr.iid }, leg.select);

        mr.notes = { nodes: await complete(found?.notes, MERGE_REQUEST_ACTIVITY.notes) };
        mr.commits = { nodes: await complete(found?.commits, MERGE_REQUEST_ACTIVITY.commits) };
        mr.pipelines = { nodes: await complete(found?.pipelines, MERGE_REQUEST_ACTIVITY.pipelines) };
      }),
    );
  }

  /** A method rather than a module constant: the labels, milestone and type are only known per run. */
  #bucketing(
    additionalInfo: Map<string, AdditionalMRInfo>,
  ): Bucketing<MergeRequest, z.infer<typeof publicMergeRequestSchema>, z.infer<typeof privateMergeRequestSchema>> {
    const infoFor = (mr: MergeRequest) => additionalInfo.get(`${mr.project.fullPath}:${mr.iid}`);

    return {
      kind: MERGE_REQUEST,
      facts: verdictFacts,
      subject: (mr) => `MR ${mr.project.fullPath}!${mr.iid}`,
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
