import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { batchedByProject, ISSUE_BATCH } from '../batching';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import { oncePerKey } from '../once_per_key';
import type { ProjectInfo } from '../projects/project_info';
import type { Bucketing } from '../publishability/buckets';
import { loggableRef } from '../publishability/loggable_ref';
import { ISSUE } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import {
  type GitLabIssues,
  type Issue,
  type IssueComments,
  type IssueCommentsQuery,
  type IssueCommentsResponse,
  type IssueNote,
  type IssueNotesQuery,
  type IssueNotesResponse,
  issueAssignedQuery,
  issueAuthoredQuery,
  issueCommentsQuery,
  issueNotesQuery,
  type Project,
} from './issue_fetch';
import { getIssueStatistics, issueAggregateStatisticsSchema, issueItemisedStatisticsSchema } from './issue_statistics';

// `satisfies` runs no excess-property check through a spread, so the redacted-output test is what
// catches a key added here reaching a private issue.
export const publicIssueSchema = z
  .object({
    issueTypes: z.array(z.union([z.literal('Authored'), z.literal('Assigned')])),
    projectId: z.string(),
    private: z.literal(false),
    createdAt: z.string(),
    closedAt: z.string().nullable(),
    weight: z.number().nullable(),
    state: z.string(),
    hasBlockingIssues: z.boolean(),
    hasEpic: z.boolean(),
    ...issueAggregateStatisticsSchema.shape,
    ...issueItemisedStatisticsSchema.shape,
    milestone: z.string().nullable(),
    // Not rendered: `network_graph_etl` and `user_details_etl` take them off the run, two to decide a node's privacy.
    confidential: z.literal(false),
    iid: z.string(),
    projectGroupFullPath: z.string().optional().nullable(),
    epicId: z.string().optional().nullable(),
    assigneeUsernames: z.array(z.string()),
    id: z.string(),
    title: z.string(),
    webUrl: httpUrlSchema,
    projectName: z.string(),
    projectFullPath: z.string(),
    authorUsername: z.string(),
    labels: z.array(z.string()),
  })
  .strict();

export const privateIssueSchema = z
  .object({
    issueTypes: z.array(z.union([z.literal('Authored'), z.literal('Assigned')])),
    projectId: z.string(),
    private: z.literal(true),
    createdAt: z.string(),
    closedAt: z.string().nullable(),
    weight: z.number().nullable(),
    state: z.string(),
    hasBlockingIssues: z.boolean(),
    hasEpic: z.boolean(),
    ...issueAggregateStatisticsSchema.shape,
    issueId: z.string(),
    milestone: z.literal(PRIVATE_MILESTONE).nullable(),
  })
  .strict();

export const issuesSchema = z
  .object({
    publicIssues: z.array(publicIssueSchema),
    privateIssues: z.array(privateIssueSchema),
  })
  .strict();

export type IssueWithType = Issue & {
  issueType: 'Authored' | 'Assigned';
};

const projectOf = (project: ProjectInfo): Project => ({
  id: project.projectId,
  name: project.name,
  fullPath: project.fullPath,
  visibility: project.visibility,
  group: project.group,
});

type UniqueIssue = Issue & { issueTypes: ('Authored' | 'Assigned')[] };

interface IssueInProject {
  id: string;
  iid: string;
  projectFullPath: string;
}

/** The aggregate is a parameter so each bucket counts the notes once. */
const sharedFields = (issue: UniqueIssue, aggregate: z.infer<typeof issueAggregateStatisticsSchema>) => ({
  issueTypes: issue.issueTypes,
  projectId: issue.project?.id ?? `gid://gitlab/Project/${issue.projectId}`,
  createdAt: issue.createdAt,
  closedAt: issue.closedAt,
  // An absent capability reads the same as a genuine absence; `run_capabilities.json` carries the difference.
  weight: issue.weight ?? null,
  state: issue.state,
  hasBlockingIssues: (issue.blockedByIssues?.nodes.length ?? 0) > 0,
  hasEpic: !!issue.epic,
  ...aggregate,
});

const ISSUES: Bucketing<UniqueIssue, z.infer<typeof publicIssueSchema>, z.infer<typeof privateIssueSchema>> = {
  kind: ISSUE,
  facts: (issue) => ({
    confidential: issue.confidential,
    projectPath: issue.project?.fullPath,
    groupRef: issue.project?.group?.fullPath,
  }),
  subject: (issue) => `issue ${loggableRef(issue.project?.fullPath)} ${issue.id}`,
  publish: (issue) => {
    const project = issue.project;
    const group = project?.group;
    // The verdict already failed closed on a missing project; `!project` is what lets the fields below read one.
    if (!project || issue.confidential || project.visibility !== 'public' || (group && group.visibility !== 'public')) {
      return null;
    }
    const stats = getIssueStatistics(issue);

    return {
      ...sharedFields(issue, stats.aggregate),
      ...stats.itemised,
      private: false,
      milestone: issue.milestone?.title ?? null,
      confidential: issue.confidential,
      iid: issue.iid,
      projectGroupFullPath: group?.fullPath,
      epicId: issue.epic?.id,
      id: issue.id,
      title: issue.title,
      webUrl: issue.webUrl,
      projectName: project.name,
      projectFullPath: project.fullPath,
      authorUsername: issue.author?.username ?? 'unknown',
      assigneeUsernames: issue.assignees?.nodes.map((assignee) => assignee.username) ?? [],
      labels: issue.labels.nodes.map((label) => label.title),
    };
  },
  redact: (issue) => ({
    ...sharedFields(issue, getIssueStatistics(issue).aggregate),
    private: true,
    issueId: issue.id,
    milestone: issue.milestone ? PRIVATE_MILESTONE : null,
  }),
};

export class IssueETLProcessor extends ETLProcessor<IssueWithType[], z.infer<typeof issuesSchema>> {
  readonly #capabilities: RunCapabilities;

  constructor(options: ETLProcessorOptions & { capabilities: RunCapabilities }) {
    super(options);
    this.#capabilities = options.capabilities;
  }

  protected getProcessorName(): string {
    return 'issues';
  }

  protected getSchema(): z.ZodObject {
    return issuesSchema;
  }

  #allAuthoredIssues: Map<string, IssueWithType> = new Map();
  #allAssignedIssues: Map<string, IssueWithType> = new Map();
  /** Both walks answer the same fields, and `#uniqueIssuesWithTypes` takes nothing but the role off the second copy. */
  #issueDetails = oncePerKey<Issue>();

  protected async extract(): Promise<IssueWithType[]> {
    await Promise.all([this.#fetchIssues('Authored'), this.#fetchIssues('Assigned')]);

    const reached = [...this.#allAuthoredIssues.values(), ...this.#allAssignedIssues.values()];
    // After both walks: the comments query is rooted at a project, and the walk answers with a bare project id.
    const comments = await this.#commentsByProject(reached);

    // An issue the batch did not answer for publishes no comments rather than failing the run.
    return reached.map((issue) => ({ ...issue, notes: { nodes: comments.get(issue.id) ?? [] } }));
  }

  async #fetchIssues(type: 'Authored' | 'Assigned') {
    const query = (type === 'Authored' ? issueAuthoredQuery : issueAssignedQuery)(this.#capabilities);

    const { year } = this.config;
    const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)).toISOString();
    const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)).toISOString();

    const issues = this.client.walkConnection<GitLabIssues, Issue>(
      query,
      { username: this.config.username, startDate, endDate },
      (response) => response.issues,
    );

    const processing: Promise<IssueWithType>[] = [];
    for await (const issue of issues) {
      processing.push(this.#processIssue(issue, type));
    }

    // In the order the walk answered, not the order details settled; a reordered output diff hides a real change.
    const collected = type === 'Authored' ? this.#allAuthoredIssues : this.#allAssignedIssues;
    for (const issue of await Promise.all(processing)) {
      collected.set(issue.id, issue);
    }
  }

  async #processIssue(issue: Issue, type: 'Authored' | 'Assigned'): Promise<IssueWithType> {
    this.logger.info(`Processing issue ${issue.id} of type ${type}`);

    const details = await this.#issueDetails(issue.id, () => this.#fetchDetails(issue));

    return { ...details, issueType: type };
  }

  /** The shared client rather than a cache of its own: the verdict reads the same project back out of it. */
  async #fetchDetails(issue: Issue): Promise<Issue> {
    const project = await this.projectInfoClient.getProjectInfoByProjectId(issue.projectId);
    if (!project) {
      this.logger.warning(`No project found for ID ${loggableRef(issue.projectId)}; redacting the issue`);
    }

    return { ...issue, project: project && projectOf(project) };
  }

  async #commentsByProject(issues: IssueWithType[]): Promise<Map<string, IssueNote[]>> {
    const asked = new Map<string, IssueInProject>();
    for (const issue of issues) {
      const projectFullPath = issue.project?.fullPath;
      // An issue whose project would not resolve has no path to ask down, and no readable comments either.
      if (projectFullPath !== undefined) {
        asked.set(issue.id, { id: issue.id, iid: issue.iid, projectFullPath });
      }
    }

    const answers = await Promise.all(
      batchedByProject(asked.values(), (issue) => issue.projectFullPath, ISSUE_BATCH).map(
        async ({ projectFullPath, batch }) => {
          this.logger.info(`Fetching comments for ${batch.length} issues in ${loggableRef(projectFullPath)}`);

          const response = await this.client.fetchGql<IssueNotesResponse>(issueNotesQuery, {
            fullPath: projectFullPath,
            iids: batch.map((issue) => issue.iid),
          } satisfies IssueNotesQuery);
          // One refusal, however many issues rode on the request.
          const project = this.reachable(response.project);
          if (!project) {
            this.logger.info(
              `Skipping the comments of ${batch.length} issues: project ${loggableRef(projectFullPath)} answered with no project`,
            );
            return [];
          }
          // Keyed by the iid the batch named: matching the answer on anything else is a second identity to trust.
          const answered = new Map((project.issues?.nodes ?? []).map((node) => [node.iid, node]));

          return Promise.all(batch.map((issue) => this.#commentsOf(issue, answered)));
        },
      ),
    );

    return new Map(answers.flat().filter((entry): entry is [string, IssueNote[]] => entry !== undefined));
  }

  async #commentsOf(
    issue: IssueInProject,
    answered: ReadonlyMap<string, IssueComments>,
  ): Promise<[string, IssueNote[]] | undefined> {
    // An issue the project answered without — deleted since the walk that named it — is one refusal of its own.
    const found = this.reachable(answered.get(issue.iid));
    if (!found) {
      return undefined;
    }

    return [
      issue.id,
      await this.client.completeConnection<IssueCommentsResponse, IssueNote>(
        found.notes,
        issueCommentsQuery,
        { fullPath: issue.projectFullPath, iid: issue.iid } satisfies IssueCommentsQuery,
        (response) => response.project?.issue?.notes,
      ),
    ];
  }

  #uniqueIssuesWithTypes(issues: IssueWithType[]) {
    const uniqueIssues = new Map<string, UniqueIssue>();

    for (const issue of issues) {
      const existingIssue = uniqueIssues.get(issue.id);
      if (existingIssue) {
        existingIssue.issueTypes.push(issue.issueType);
      } else {
        uniqueIssues.set(issue.id, { ...issue, issueTypes: [issue.issueType] });
      }
    }

    return Array.from(uniqueIssues.values());
  }

  protected async transform(data: IssueWithType[]): Promise<z.infer<typeof issuesSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(this.#uniqueIssuesWithTypes(data), ISSUES);

    return {
      publicIssues: publicBucket,
      privateIssues: privateBucket,
    };
  }
}
