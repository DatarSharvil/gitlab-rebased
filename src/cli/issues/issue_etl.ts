import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { batchedByProject, ISSUE_BATCH } from '../batching';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import { loggableRef } from '../logger';
import { oncePerKey } from '../once_per_key';
import type { ProjectInfo } from '../projects/project_info';
import type { Bucketing } from '../publishability/buckets';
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

/** What the shared client holds of a project, in the fields an issue publishes and buckets on. */
const projectOf = (project: ProjectInfo): Project => ({
  id: project.projectId,
  name: project.name,
  fullPath: project.fullPath,
  visibility: project.visibility,
  group: project.group,
});

/** One issue with the types it was reached by merged, which is what reaches the buckets. */
type UniqueIssue = Issue & { issueTypes: ('Authored' | 'Assigned')[] };

/**
 * An issue in the terms the comments batch addresses it by: the project that answers for it, the
 * iid it is named by there, and the id the answer is written back under.
 */
interface IssueInProject {
  id: string;
  iid: string;
  projectFullPath: string;
}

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
   * One issue's project, looked up once however many of the two walks reached it.
   *
   * The copy the second role gets is the one whichever walk reached the issue first returned. Both
   * walks are built from the one query document, so the two carry the same fields of the same
   * issue — and `#uniqueIssuesWithTypes` keeps the first copy and takes nothing but the role off
   * the second, so no published value comes from the copy that is dropped.
   */
  #issueDetails = oncePerKey<Issue>();

  /**
   * The comments come after both walks rather than beside them, because the query that asks for
   * them is rooted at a project and the walk answers with a bare project id. Every issue has to be
   * in hand, with its project resolved, before the first batch can be cut.
   */
  protected async extract(): Promise<IssueWithType[]> {
    await Promise.all([this.#fetchIssues('Authored'), this.#fetchIssues('Assigned')]);

    const reached = [...this.#allAuthoredIssues.values(), ...this.#allAssignedIssues.values()];
    const comments = await this.#commentsByProject(reached);

    // An issue the batch did not answer for publishes no comments, which is what an issue in a
    // project the token cannot read published before this as well.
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

  /**
   * The shared client rather than a cache of this processor's own: the verdict on every issue
   * reads the same project back out of it by full path, which a second lookup here would have
   * paid for twice.
   */
  async #fetchDetails(issue: Issue): Promise<Issue> {
    const project = await this.projectInfoClient.getProjectInfoByProjectId(issue.projectId);
    if (!project) {
      this.logger.warning(`No project found for ID ${loggableRef(issue.projectId)}; redacting the issue`);
    }

    return { ...issue, project: project && projectOf(project) };
  }

  /**
   * The comments of every issue the walks reached, a project's at a time, and a walk on for the
   * issue whose first page promised more.
   *
   * An issue whose project would not resolve is not asked about at all. It has no path to ask down,
   * and nothing to ask for either: a project the token cannot read holds no comments it can read.
   *
   * Two ways an issue the batch did ask about comes back with nothing, counted once each. A project
   * the token cannot read answers with no project at all, which is one refusal however many issues
   * rode on the request. A project that answers without an issue it was asked about — one deleted
   * since the walk that named it — is one refusal for that issue, because a batch is the only place
   * the two can differ and an issue silently published at no comments is what this count exists to
   * report.
   */
  async #commentsByProject(issues: IssueWithType[]): Promise<Map<string, IssueNote[]>> {
    const asked = new Map<string, IssueInProject>();
    for (const issue of issues) {
      const projectFullPath = issue.project?.fullPath;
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
          const project = this.reachable(response.project);
          if (!project) {
            this.logger.info(
              `Skipping the comments of ${batch.length} issues: project ${loggableRef(projectFullPath)} answered with no project`,
            );
            return [];
          }
          // By the iid the batch named it, which is the only key that cannot disagree: an issue is
          // asked for by iid, so matching the answer on anything else is a second identity to trust.
          const answered = new Map((project.issues?.nodes ?? []).map((node) => [node.iid, node]));

          return Promise.all(batch.map((issue) => this.#commentsOf(issue, answered)));
        },
      ),
    );

    return new Map(answers.flat().filter((entry): entry is [string, IssueNote[]] => entry !== undefined));
  }

  /** One issue of a batch, off the answer that batch came back with. */
  async #commentsOf(
    issue: IssueInProject,
    answered: ReadonlyMap<string, IssueComments>,
  ): Promise<[string, IssueNote[]] | undefined> {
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
