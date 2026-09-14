import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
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

// The redacted schema declares every key it carries and shares no block with the public one. That
// is not enough to keep a key added below off a private merge request: the push site spreads a
// shared object, and `satisfies` runs no excess-property check through a spread. The test that
// parses the redacted output is what catches it.
export const publicMergeRequestSchema = z
  .object({
    mrId: z.string(),
    projectId: z.string(),
    private: z.literal(false),
    // The raw fact behind the verdict beside it, so a classifier that answers wrongly fails this
    // parse rather than publishing. Nothing renders it.
    projectVisibility: z.literal('public'),
    createdAt: z.string(),
    mergedAt: z.string().nullable().optional(),
    ...mergeRequestAggregateStatisticsSchema.shape,
    ...mergeRequestItemisedStatisticsSchema.shape,
    milestone: z.string().optional().nullable(),
    // Nothing renders these three. `network_graph_etl` reads them back off disk: `iid` to fetch a
    // merge request's related issues, `mrType` to type its graph node, and `projectGroupFullPath`
    // to decide whether that node is private.
    iid: z.string(),
    mrType: z.union([z.literal('Reviewed'), z.literal('Authored'), z.literal('Assigned')]),
    projectGroupFullPath: z.string().optional().nullable(),
    title: z.string(),
    webUrl: httpUrlSchema,
    projectName: z.string(),
    projectFullPath: z.string(),
    // Not .strict(), unlike every other object here: these elements are emitted by value off the
    // GraphQL response, so refusing an unrecognised key would rest on the server rather than on us.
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

/** What both buckets carry. */
const sharedFields = (mr: MergeRequest) => ({
  createdAt: mr.createdAt,
  mergedAt: mr.mergedAt,
  mrId: mr.id,
  projectId: mr.project.id,
});

/**
 * What a merge request contributes to its own verdict. A merge request carries no confidentiality
 * flag of its own, so it contributes a flat `false`.
 */
const verdictFacts = (mr: MergeRequest): RecordFacts => ({
  confidential: false,
  projectPath: mr.project.fullPath,
  groupRef: mr.project.group?.fullPath,
});

/**
 * One activity request: the project it addresses, what the records in it are worth fetching, and
 * those records. Both of the first two are fixed across a request — the path because the query
 * names one project, the disposition because it is what the `@include` flags are read off.
 */
interface ActivityBatch {
  projectPath: string;
  isPrivate: boolean;
  records: MergeRequest[];
}

/** A list cut into the requests it takes, at whatever the query asking is bounded by. */
const inBatches = <TRecord>(records: readonly TRecord[], size: number): TRecord[][] => {
  const batches: TRecord[][] = [];
  for (let index = 0; index < records.length; index += size) {
    batches.push(records.slice(index, index + size));
  }
  return batches;
};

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

  /**
   * One verdict per distinct set of facts, for the run. This processor asks twice — once to decide
   * what a record is worth fetching, and again at the bucketing to decide what to publish — and the
   * two have to agree: a record the first ask withholds is not walked, so a second ask that came
   * back public would publish it with the comments and commits of one that has none.
   *
   * They can differ because neither client remembers a lookup that failed, deliberately, so that a
   * refusal is retried rather than cached. This holds one run's answer still; it does not cache
   * across runs. Keyed off the whole of `facts` rather than the fields named here today, so a fact
   * added to the classification cannot quietly collide two records onto one verdict.
   */
  protected override verdict(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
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
        // Keyed off the capability rather than off the value, which keeps the two absences apart:
        // a diff the query never asked for becomes an empty one here, while a diff missing after
        // the query asked for it stays missing and stops the run at the statistics pass. `??`
        // would quietly turn the second into `totalLinesAdded: 0` and charts drawn to zero.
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

  /**
   * The three connections a merge request's statistics are folded from, asked for by
   * `mergeRequestActivityQuery` a project's merge requests at a time — which is where what that
   * selects and why is written down. The verdict is reached first because it is what the selection
   * narrows on, and so what decides which batch a record belongs to.
   *
   * The query is all or nothing. A part of it that fails takes the whole batch with it and fails
   * the run, as each connection did on its own — a merge request published with the comments of a
   * connection that answered and none of one that did not is a figure drawn to a number nobody
   * measured.
   */
  async #attachActivity(mergeRequests: MergeRequest[]): Promise<void> {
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

  /**
   * One batch: the first page of each selected connection for every merge request in it, and a walk
   * on for a record whose page promised more.
   *
   * Two ways a record comes back with nothing, counted once each. A project the token cannot read
   * answers with no project at all, which is one refusal however many records rode on the request.
   * A project that answers without a record it was asked about — a merge request deleted between
   * the list walk and this request — is one refusal for that record, because a batch is the only
   * place the two can differ and a record silently at zero is what this count exists to report.
   */
  async #fetchActivity({ projectPath, isPrivate, records }: ActivityBatch): Promise<void> {
    this.logger.safe(`Fetching comments, commits and pipelines for ${records.length} MRs in ${projectPath}`);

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
        // Already counted, once, for every record on it.
        const found = project === undefined ? undefined : this.reachable(answered.get(mr.iid));
        // A connection the batch did not select is absent rather than empty, and absent is the one
        // state that costs nothing to complete: there is no page to walk on from.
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

  /**
   * How a merge request buckets. The labels and the milestone come from a second query answered
   * per run, and the type from the variant this processor is, so this is built here rather than
   * declared once at module scope.
   */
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
