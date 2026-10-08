import { z } from 'zod';
import { A_FIELD, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { theYear } from '~/shared/years';
import { CONNECTION_PAGE, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import type { ProjectInfo } from '../projects/project_info';
import type { Bucketing } from '../publishability/buckets';
import { ISSUE } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { batchedByProject, ISSUE_BATCH } from '../run/batching';
import {
  commentAggregateStatisticsSchema,
  commentItemisedStatisticsSchema,
  commentStatistics,
} from '../run/comment_statistics';
import { ETLProcessor } from '../run/etl_processor';
import { oncePerKey } from '../run/once_per_key';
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

// `satisfies` runs no excess-property check through a spread.
export const publicIssueSchema = z
  .object({
    issueTypes: listOf(z.union([z.literal('Authored'), z.literal('Assigned')])),
    projectId: text(A_FIELD),
    private: z.literal(false),
    createdAt: text(A_FIELD),
    closedAt: text(A_FIELD).nullable(),
    weight: z.number().nullable(),
    state: text(A_FIELD),
    hasBlockingIssues: z.boolean(),
    hasEpic: z.boolean(),
    ...commentAggregateStatisticsSchema.shape,
    ...commentItemisedStatisticsSchema.shape,
    milestone: text(UNBOUNDED_TEXT).nullable(),
    confidential: z.literal(false),
    iid: text(A_FIELD),
    projectGroupFullPath: text(A_FIELD).optional().nullable(),
    epicId: text(A_FIELD).optional().nullable(),
    assigneeUsernames: listOf(text(A_FIELD)),
    id: text(A_FIELD),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
    projectName: text(A_FIELD),
    projectFullPath: text(A_FIELD),
    authorUsername: text(A_FIELD),
    labels: listOf(text(A_FIELD)),
  })
  .strict();

export const privateIssueSchema = z
  .object({
    issueTypes: listOf(z.union([z.literal('Authored'), z.literal('Assigned')])),
    projectId: text(A_FIELD),
    private: z.literal(true),
    createdAt: text(A_FIELD),
    closedAt: text(A_FIELD).nullable(),
    weight: z.number().nullable(),
    state: text(A_FIELD),
    hasBlockingIssues: z.boolean(),
    hasEpic: z.boolean(),
    ...commentAggregateStatisticsSchema.shape,
    issueId: text(A_FIELD),
    milestone: z.literal(PRIVATE_MILESTONE).nullable(),
  })
  .strict();

export const issuesSchema = z
  .object({
    publicIssues: listOf(publicIssueSchema),
    privateIssues: listOf(privateIssueSchema),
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

const sharedFields = (issue: UniqueIssue, aggregate: z.infer<typeof commentAggregateStatisticsSchema>) => ({
  issueTypes: issue.issueTypes,
  projectId: issue.project?.id ?? `gid://gitlab/Project/${issue.projectId}`,
  createdAt: issue.createdAt,
  closedAt: issue.closedAt,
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
    projectId: issue.project?.id,
    groupRef: issue.project?.group?.fullPath,
  }),
  subject: (issue, ref) => `issue ${ref(issue.project?.fullPath)} ${issue.id}`,
  publish: (issue) => {
    const project = issue.project;
    const group = project?.group;
    if (!project || issue.confidential || project.visibility !== 'public' || (group && group.visibility !== 'public')) {
      return null;
    }
    const stats = commentStatistics(issue.notes?.nodes);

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
    ...sharedFields(issue, commentStatistics(issue.notes?.nodes).aggregate),
    private: true,
    issueId: issue.id,
    milestone: issue.milestone ? PRIVATE_MILESTONE : null,
  }),
};

export class IssueETLProcessor extends ETLProcessor<IssueWithType[], z.infer<typeof issuesSchema>> {
  readonly takes = ['run_capabilities'] as const;

  readonly gathers = { set: 'issues', schema: issuesSchema } as const;

  #allAuthoredIssues: Map<string, IssueWithType> = new Map();
  #allAssignedIssues: Map<string, IssueWithType> = new Map();
  #issueDetails = oncePerKey<Issue>();

  protected async extract(): Promise<IssueWithType[]> {
    const [authored, assigned] = await Promise.all([this.#walk('Authored'), this.#walk('Assigned')]);
    await this.projectInfoClient.prefetchProjectsByProjectId(
      [...authored, ...assigned].map((issue) => issue.projectId),
    );
    await Promise.all([this.#collect(authored, 'Authored'), this.#collect(assigned, 'Assigned')]);

    const reached = [...this.#allAuthoredIssues.values(), ...this.#allAssignedIssues.values()];
    const comments = await this.#commentsByProject(reached);

    return reached.map((issue) => ({ ...issue, notes: { nodes: comments.get(issue.id) ?? [] } }));
  }

  async #walk(type: 'Authored' | 'Assigned'): Promise<Issue[]> {
    const query = (type === 'Authored' ? issueAuthoredQuery : issueAssignedQuery)(this.take('run_capabilities'));

    const { startDate, endDate } = theYear(this.config.year);

    const issues = this.client.walkConnection<GitLabIssues, Issue>(
      query,
      { username: this.config.username, startDate, endDate },
      (response) => response.issues,
    );

    const walked: Issue[] = [];
    for await (const issue of issues) {
      walked.push(issue);
    }
    return walked;
  }

  async #collect(issues: Issue[], type: 'Authored' | 'Assigned'): Promise<void> {
    const collected = type === 'Authored' ? this.#allAuthoredIssues : this.#allAssignedIssues;
    for (const issue of await Promise.all(issues.map((issue) => this.#processIssue(issue, type)))) {
      collected.set(issue.id, issue);
    }
  }

  async #processIssue(issue: Issue, type: 'Authored' | 'Assigned'): Promise<IssueWithType> {
    this.logger.info(`Processing issue ${issue.id} of type ${type}`);

    const details = await this.#issueDetails(issue.id, () => this.#fetchDetails(issue));

    return { ...details, issueType: type };
  }

  async #fetchDetails(issue: Issue): Promise<Issue> {
    const project = await this.projectInfoClient.getProjectInfoByProjectId(issue.projectId);
    if (!project) {
      this.logger.warning(`No project found for ID ${this.logger.ref(issue.projectId)}; redacting the issue`);
    }

    return { ...issue, project: project && projectOf(project) };
  }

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
          this.logger.info(`Fetching comments for ${batch.length} issues in ${this.logger.ref(projectFullPath)}`);

          const parts = await this.client.askInHalves(
            batch,
            async (part) => {
              const response = await this.client.fetchGql<IssueNotesResponse>(issueNotesQuery, {
                fullPath: projectFullPath,
                iids: part.map((issue) => issue.iid),
              } satisfies IssueNotesQuery);
              const project = this.reachable(response.project);
              return project && (project.issues?.nodes ?? []);
            },
            async (issue) => [await this.#pagedComments(issue)],
          );
          if (parts.some((nodes) => nodes === undefined)) {
            this.logger.info(
              `Skipping the comments of ${batch.length} issues: project ${this.logger.ref(projectFullPath)} answered with no project`,
            );
            return [];
          }
          const answered = new Map(parts.flatMap((nodes) => nodes ?? []).map((node) => [node.iid, node]));

          return Promise.all(batch.map((issue) => this.#commentsOf(issue, answered)));
        },
      ),
    );

    return new Map(answers.flat().filter((entry): entry is [string, IssueNote[]] => entry !== undefined));
  }

  async #pagedComments(issue: IssueInProject): Promise<IssueComments> {
    const nodes = await this.client.drainConnection<IssueCommentsResponse, IssueNote>(
      issueCommentsQuery,
      { fullPath: issue.projectFullPath, iid: issue.iid } satisfies IssueCommentsQuery,
      (response) => response.project?.issue?.notes,
      PAGE_AFTER_A_TIMEOUT,
    );

    return { iid: issue.iid, notes: wholeConnection(nodes) };
  }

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
        CONNECTION_PAGE,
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
