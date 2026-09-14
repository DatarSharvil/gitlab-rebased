import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import { loggableRef } from '../logger';
import { oncePerKey } from '../once_per_key';
import type { Bucketing } from '../publishability/buckets';
import { ISSUE } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { singleFlight } from '../single_flight';
import {
  type GitLabIssues,
  type Issue,
  type IssueNote,
  type IssueNotesResponse,
  issueAssignedQuery,
  issueAuthoredQuery,
  issueNotesQuery,
  type Project,
  type ProjectResponse,
  projectDetailsQuery,
} from './issue_fetch';
import { getIssueStatistics, issueAggregateStatisticsSchema, issueItemisedStatisticsSchema } from './issue_statistics';

// The redacted schema declares every key it carries and shares no block with the public one. That
// is not enough to keep a key added above off a private issue: the push site below spreads a
// shared object, and `satisfies` runs no excess-property check through a spread. The test that
// parses the redacted output is what catches it.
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
    // Nothing renders these five. They are read back off disk: `network_graph_etl` needs `iid` to
    // fetch an issue's merge requests, `confidential` and `projectGroupFullPath` to decide whether
    // a graph node is private, and `epicId` to draw the epic edge; `user_details_etl` needs
    // `assigneeUsernames` to seed the collaborator profile fetch.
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

/** One issue with the types it was reached by merged, which is what reaches the buckets. */
type UniqueIssue = Issue & { issueTypes: ('Authored' | 'Assigned')[] };

/** What both buckets carry. The aggregate is a parameter so each bucket counts the notes once. */
const sharedFields = (issue: UniqueIssue, aggregate: z.infer<typeof issueAggregateStatisticsSchema>) => ({
  issueTypes: issue.issueTypes,
  projectId: issue.project?.id ?? `gid://gitlab/Project/${issue.projectId}`,
  createdAt: issue.createdAt,
  closedAt: issue.closedAt,
  // An instance that cannot answer for a field says nothing about the issue, so these read
  // the same as a genuine absence. `run_capabilities.json` carries the difference.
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
    // The verdict `bucket()` already took fails closed on a missing project, so `!project` is not
    // what catches one: it is what lets the fields below read a project at all.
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
  /**
   * One issue's project and comments, fetched once however many of the two walks reached it.
   *
   * The copy the second role gets is the one whichever walk reached the issue first returned. Both
   * walks are built from the one query document, so the two carry the same fields of the same
   * issue — and `#uniqueIssuesWithTypes` keeps the first copy and takes nothing but the role off
   * the second, so no published value comes from the copy that is dropped.
   */
  #issueDetails = oncePerKey<Issue>();
  #projectCache: Map<string, Project> = new Map();
  #fetchingProject = singleFlight<Project | undefined>();

  async #fetchProject(projectId: string): Promise<Project | undefined> {
    return this.#fetchingProject(projectId, async () => {
      this.logger.info(`Fetching project details for ${projectId}`);
      const response = await this.client.fetchGql<ProjectResponse>(projectDetailsQuery, {
        ids: [`gid://gitlab/Project/${projectId}`],
      });
      return response.projects.nodes[0];
    });
  }

  protected async extract(): Promise<IssueWithType[]> {
    await Promise.all([this.#fetchIssues('Authored'), this.#fetchIssues('Assigned')]);

    return [...this.#allAuthoredIssues.values(), ...this.#allAssignedIssues.values()];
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

    // Collected in the order the walk answered rather than the order each issue's details settled.
    // A map filled as each one finishes is a reading of how long each one took, so it moves under
    // any change to what this asks for — and an output diff that is mostly rows changing places
    // hides the change somebody has to approve.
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

  async #fetchDetails(issue: Issue): Promise<Issue> {
    if (!this.#projectCache.has(issue.projectId)) {
      const project = await this.#fetchProject(issue.projectId);
      if (project) {
        this.#projectCache.set(issue.projectId, project);
      } else {
        this.logger.warning(`No project found for ID ${loggableRef(issue.projectId)}; redacting the issue`);
      }
    }

    const notes = await this.#fetchIssueNotes(issue);

    return { ...issue, project: this.#projectCache.get(issue.projectId), notes: { nodes: notes } };
  }

  async #fetchIssueNotes(issue: Issue): Promise<IssueNote[]> {
    this.logger.info(`Fetching notes for issue ${issue.id}`);

    return this.client.drainConnection<IssueNotesResponse, IssueNote>(
      issueNotesQuery,
      { id: issue.id },
      (response) => this.reachable(response.issue)?.notes,
    );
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
