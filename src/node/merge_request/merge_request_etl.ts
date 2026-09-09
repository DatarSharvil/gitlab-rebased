import { z } from 'zod';
import type { RunCapabilities } from '../../shared/capabilities';
import { httpUrlSchema } from '../../shared/httpUrlSchema';
import { responseStatus } from '../client';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import type { GroupInfoClient } from '../groups/group_info_client';
import type { ProjectInfoClient } from '../projects/project_info_client';
import { PRIVATE_MILESTONE } from '../redaction';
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
    const allNotes: MRNote[] = [];

    const notes = this.client.walkConnection<MergeRequestNotesResponse, MRNote>(
      mergeRequestNotesQuery,
      { fullPath: projectPath, iid },
      (response) => this.reachable(response.project?.mergeRequest)?.notes,
    );

    for await (const note of notes) {
      allNotes.push(note);
    }

    return allNotes;
  }

  async #fetchMRCommits(projectPath: string, iid: string): Promise<MRCommit[]> {
    this.logger.safe(`Fetching commits for MR ${projectPath}!${iid}`);
    const allCommits: MRCommit[] = [];

    const commits = this.client.walkConnection<MergeRequestCommitsResponse, MRCommit>(
      mergeRequestCommitsQuery,
      { fullPath: projectPath, iid },
      (response) => this.reachable(response.project?.mergeRequest)?.commits,
    );

    for await (const commit of commits) {
      allCommits.push(commit);
    }

    return allCommits;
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

  async #attachDetails(mergeRequests: MergeRequest[]): Promise<void> {
    await Promise.all(
      mergeRequests.map(async (mr) => {
        const [notes, commits, pipelines] = await Promise.all([
          this.#fetchMRNotes(mr.project.fullPath, mr.iid),
          this.#fetchMRCommits(mr.project.fullPath, mr.iid),
          this.#fetchMRPipelines(mr.project.fullPath, mr.iid),
        ]);

        mr.notes = { nodes: notes };
        mr.commits = { nodes: commits };
        mr.pipelines = { nodes: pipelines };
      }),
    );
  }

  protected async transform(data: {
    mergeRequests: MergeRequest[];
    additionalInfo: Map<string, AdditionalMRInfo>;
  }): Promise<z.infer<typeof mergeRequestsSchema>> {
    const combinedMergeRequests = data.mergeRequests;

    const publicMergeRequests: z.infer<typeof publicMergeRequestSchema>[] = [];
    const privateMergeRequests: z.infer<typeof privateMergeRequestSchema>[] = [];

    for (const mr of combinedMergeRequests) {
      const mrStats = getMergeRequestStatistics(mr);
      const { isPrivate, reason } = await this.#isMRPrivate(mr);
      const sharedProperties = {
        createdAt: mr.createdAt,
        mergedAt: mr.mergedAt,
        mrId: mr.id,
        projectId: mr.project.id,
      };

      const additionalMRInfo = data.additionalInfo.get(`${mr.project.fullPath}:${mr.iid}`);

      // isMergeRequestPrivate already fails closed; the redundant test narrows visibility to the
      // literal the public schema declares, so a disagreement redacts rather than ending the run.
      if (isPrivate || mr.project.visibility !== 'public') {
        this.logger.safe(
          `Marking MR ${mr.project.fullPath}!${mr.iid} as private: ${isPrivate ? reason : 'raw visibility facts'}`,
        );
        privateMergeRequests.push({
          ...sharedProperties,
          ...mrStats.aggregate,
          private: true,
          milestone: additionalMRInfo?.milestone ? PRIVATE_MILESTONE : null,
        } satisfies z.infer<typeof privateMergeRequestSchema>);
        continue;
      }

      publicMergeRequests.push({
        ...sharedProperties,
        ...mrStats.aggregate,
        ...mrStats.itemised,
        private: isPrivate,
        projectVisibility: mr.project.visibility,
        iid: mr.iid,
        mrType: this.#variant.mrType,
        projectGroupFullPath: mr.project.group?.fullPath,
        projectId: mr.project.id,
        authorUsername: mr.author.username,
        diffStats: mr.diffStats,
        projectName: mr.project.name,
        projectFullPath: mr.project.fullPath,
        title: mr.title,
        webUrl: mr.webUrl,
        reviewerUsernames: mr.reviewers.nodes.map((reviewer) => reviewer.username),
        labels: additionalMRInfo?.labels.nodes.map((label) => label.title),
        milestone: additionalMRInfo?.milestone?.title,
      });
    }

    return {
      publicMergeRequests: publicMergeRequests,
      privateMergeRequests: privateMergeRequests,
    };
  }

  async #isMRPrivate(mr: MergeRequest): Promise<{ isPrivate: boolean; reason: string }> {
    return isMergeRequestPrivate(
      {
        projectFullPath: mr.project.fullPath,
        groupFullPath: mr.project.group?.fullPath,
      },
      this.projectInfoClient,
      this.groupInfoClient,
    );
  }
}

/**
 * Reusable method for both the ETL and the network graph.
 * TODO: Move to a shared location.
 */
export const isMergeRequestPrivate = async (
  mr: {
    projectFullPath?: string | null;
    groupFullPath?: string | null;
  },
  projectInfoClient: ProjectInfoClient,
  groupInfoClient: GroupInfoClient,
) => {
  if (!mr.projectFullPath) return { isPrivate: true, reason: 'No project' };
  const projectInfo = await projectInfoClient.projectPublicSettings(mr.projectFullPath, 'fullPath');
  let groupVisibilitySettings: { isVisible: boolean; reason: string } | undefined;
  if (mr.groupFullPath) {
    groupVisibilitySettings = await groupInfoClient.isGroupVisible(mr.groupFullPath, 'fullPath');
  }
  if (!projectInfo.mrsPublic) {
    return { isPrivate: true, reason: 'MRs are not public' };
  }
  if (!projectInfo.projectPublic) {
    return { isPrivate: true, reason: 'Project is not public' };
  }
  if (groupVisibilitySettings && !groupVisibilitySettings.isVisible) {
    return { isPrivate: true, reason: groupVisibilitySettings.reason };
  }
  return { isPrivate: false, reason: 'MR is public' };
};
