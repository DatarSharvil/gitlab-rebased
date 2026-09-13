import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { responseStatus } from '../client';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import type { Bucketing } from '../publishability/buckets';
import { MERGE_REQUEST, type RecordFacts, type RecordKind, type Verdict } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import type {
  AdditionalMRInfo,
  AdditionalMRInfoResponse,
  DiffStats,
  FetchedMergeRequest,
  FetchedMRPipeline,
  GitLabMRs,
  MergeRequest,
  MergeRequestCommitsResponse,
  MergeRequestNotesResponse,
  MergeRequestPipelinesResponse,
  MRCommit,
  MRJob,
  MRNote,
  MRPipeline,
} from './merge_request_fetch';
import {
  additionalMRInfoQuery,
  JOBS_PER_PAGE,
  mergeRequestCommitsQuery,
  mergeRequestNotesQuery,
  mergeRequestPipelinesQuery,
  mergeRequestsQuery,
  pipelineJobsSchema,
  pipelineJobsUrl,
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

  async #fetchMRNotes(projectPath: string, iid: string): Promise<MRNote[]> {
    this.logger.safe(`Fetching notes for MR ${projectPath}!${iid}`);

    return this.client.drainConnection<MergeRequestNotesResponse, MRNote>(
      mergeRequestNotesQuery,
      { fullPath: projectPath, iid },
      (response) => this.reachable(response.project?.mergeRequest)?.notes,
    );
  }

  async #fetchMRCommits(projectPath: string, iid: string): Promise<MRCommit[]> {
    this.logger.safe(`Fetching commits for MR ${projectPath}!${iid}`);

    return this.client.drainConnection<MergeRequestCommitsResponse, MRCommit>(
      mergeRequestCommitsQuery,
      { fullPath: projectPath, iid },
      (response) => this.reachable(response.project?.mergeRequest)?.commits,
    );
  }

  async #fetchMRPipelines(projectPath: string, iid: string): Promise<MRPipeline[]> {
    this.logger.safe(`Fetching pipelines for MR ${projectPath}!${iid}`);

    const pipelines = this.client.walkConnection<MergeRequestPipelinesResponse, FetchedMRPipeline>(
      mergeRequestPipelinesQuery,
      { fullPath: projectPath, iid },
      (response) => this.reachable(response.project?.mergeRequest)?.pipelines,
    );

    const pending: Promise<MRPipeline>[] = [];
    for await (const pipeline of pipelines) {
      pending.push(this.#withJobs(pipeline));
    }

    return Promise.all(pending);
  }

  /** A short page is the only thing that ends the walk; everything else throws. */
  static readonly MAX_JOB_PAGES = 100;

  #pipelinesRefusingJobs = 0;

  async #withJobs(pipeline: FetchedMRPipeline): Promise<MRPipeline> {
    if (pipeline.project === null) {
      return { ...pipeline, jobs: { nodes: [] } };
    }

    const jobs: MRJob[] = [];
    for (let page = 1; ; page++) {
      let response: unknown;
      try {
        response = await this.client.fetchRest<unknown>(
          pipelineJobsUrl(
            this.config.instanceUrl,
            pipeline.project.fullPath,
            Number(pipeline.id.split('/').pop()),
            page,
          ),
        );
      } catch (error) {
        // A project that hides its job logs answers 404 to members and non-members alike, and to
        // a legacy token too, so this is the project's setting rather than the token's class. A
        // fine-grained token is refused with 403 on any project the user is not a member of,
        // which is the project's reach rather than its settings. The pipeline itself still counts.
        const status = responseStatus(error);
        if (status === 403) {
          this.#pipelinesRefusingJobs++;
        }
        if (status === 403 || status === 404) {
          return { ...pipeline, jobs: { nodes: [] } };
        }
        throw error;
      }

      const parsed = pipelineJobsSchema.parse(response);
      // A job GitLab reports no duration for has not finished, and adding it to a total would
      // count it as instant. Filtered after the page is sized, so a page of unfinished jobs does
      // not read as the last one.
      jobs.push(...parsed.filter((job): job is MRJob => job.duration !== null));

      if (parsed.length < JOBS_PER_PAGE) {
        return { ...pipeline, jobs: { nodes: jobs } };
      }
      if (page >= MergeRequestETLProcessor.MAX_JOB_PAGES) {
        throw new Error(
          `Pipeline ${pipeline.id} returned more than ${MergeRequestETLProcessor.MAX_JOB_PAGES * JOBS_PER_PAGE} jobs without a short page`,
        );
      }
    }
  }

  protected async extract(): Promise<{ mergeRequests: MergeRequest[]; additionalInfo: Map<string, AdditionalMRInfo> }> {
    const { year } = this.config;
    const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)).toISOString();
    const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)).toISOString();

    const mergeRequests = await this.#fetchMergeRequests(startDate, endDate);
    this.logger.info(`Found ${mergeRequests.length} ${this.#variant.mrType} MRs`);

    const additionalInfo = await this.#fetchAdditionalInfo(mergeRequests);
    await this.#attachDetails(mergeRequests);
    this.#reportRefusedJobs();

    return { mergeRequests, additionalInfo };
  }

  // The site cannot say this: `GitLabCIStats.vue` gets no capability record, and the pipeline
  // totals beside the shortened job totals are GraphQL's and stay complete.
  #reportRefusedJobs(): void {
    if (this.#pipelinesRefusingJobs === 0) {
      return;
    }

    this.logger.warning(
      `Job details for ${this.#pipelinesRefusingJobs} ${this.#variant.mrType} MR pipeline(s) were refused: ` +
        'a fine-grained token cannot read the jobs of a project you are not a member of, so the CI job ' +
        'statistics are short. A legacy token reads them.',
    );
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
    const batchSize = 10;
    const batches: { projectPath: string; iids: string[] }[] = [];

    for (const [projectPath, iids] of this.#groupMRsByProject(mergeRequests)) {
      for (let i = 0; i < iids.length; i += batchSize) {
        batches.push({ projectPath, iids: iids.slice(i, i + batchSize) });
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
   * The three connections a merge request's statistics are folded from, fetched for the records
   * that publish them. The verdict comes first because it is what says which those are: a redacted
   * merge request carries its pipeline totals and nothing else these walks fill, so the comments
   * and the commits are two requests spent on fields it is about to leave off.
   */
  async #attachDetails(mergeRequests: MergeRequest[]): Promise<void> {
    await Promise.all(
      mergeRequests.map(async (mr) => {
        const { isPrivate } = await this.verdict(MERGE_REQUEST, verdictFacts(mr));
        const [notes, commits, pipelines] = await Promise.all([
          isPrivate ? [] : this.#fetchMRNotes(mr.project.fullPath, mr.iid),
          isPrivate ? [] : this.#fetchMRCommits(mr.project.fullPath, mr.iid),
          this.#fetchMRPipelines(mr.project.fullPath, mr.iid),
        ]);

        mr.notes = { nodes: notes };
        mr.commits = { nodes: commits };
        mr.pipelines = { nodes: pipelines };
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
