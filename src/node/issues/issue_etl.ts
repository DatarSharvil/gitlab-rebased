import { z } from 'zod';
import { httpUrlSchema } from '../../shared/httpUrlSchema';
import type { RunCapabilities } from '../capabilities/capabilities_etl';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import type { GroupInfoClient } from '../groups/group_info_client';
import { loggableRef } from '../logger';
import type { ProjectInfoClient } from '../projects/project_info_client';
import { PRIVATE_MILESTONE } from '../redaction';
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

    const processing: Promise<void>[] = [];
    for await (const issue of issues) {
      processing.push(this.#processIssue(issue, type));
    }

    await Promise.all(processing);
  }

  async #processIssue(issue: Issue, type: 'Authored' | 'Assigned') {
    this.logger.info(`Processing issue ${issue.id} of type ${type}`);

    if (!this.#projectCache.has(issue.projectId)) {
      const project = await this.#fetchProject(issue.projectId);
      if (project) {
        this.#projectCache.set(issue.projectId, project);
      } else {
        this.logger.warning(`No project found for ID ${loggableRef(issue.projectId)}; redacting the issue`);
      }
    }

    const notes = await this.#fetchIssueNotes(issue);
    const issueWithDetails: IssueWithType = {
      ...issue,
      project: this.#projectCache.get(issue.projectId),
      notes: { nodes: notes },
      issueType: type,
    };

    if (type === 'Authored') {
      this.#allAuthoredIssues.set(issue.id, issueWithDetails);
    } else {
      this.#allAssignedIssues.set(issue.id, issueWithDetails);
    }
  }

  async #fetchIssueNotes(issue: Issue): Promise<IssueNote[]> {
    this.logger.info(`Fetching notes for issue ${issue.id}`);
    const allNotes: IssueNote[] = [];

    const notes = this.client.walkConnection<IssueNotesResponse, IssueNote>(
      issueNotesQuery,
      { id: issue.id },
      (response) => this.reachable(response.issue)?.notes,
    );

    for await (const note of notes) {
      allNotes.push(note);
    }

    return allNotes;
  }

  #uniqueIssuesWithTypes(issues: IssueWithType[]) {
    const uniqueIssues = new Map<string, Issue & { issueTypes: ('Authored' | 'Assigned')[] }>();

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
    const publicIssues: z.infer<typeof publicIssueSchema>[] = [];
    const privateIssues: z.infer<typeof privateIssueSchema>[] = [];

    const uniqueIssuesWithTypes = this.#uniqueIssuesWithTypes(data);

    for (const issue of uniqueIssuesWithTypes) {
      const project = issue.project;
      const { isPrivate, reason } = await this.#isIssuePrivate(issue);
      const issueStats = getIssueStatistics(issue);

      const sharedProperties = {
        issueTypes: issue.issueTypes,
        projectId: project?.id ?? `gid://gitlab/Project/${issue.projectId}`,
        createdAt: issue.createdAt,
        closedAt: issue.closedAt,
        // An instance that cannot answer for a field says nothing about the issue, so these read
        // the same as a genuine absence. `run_capabilities.json` carries the difference.
        weight: issue.weight ?? null,
        state: issue.state,
        hasBlockingIssues: (issue.blockedByIssues?.nodes.length ?? 0) > 0,
        hasEpic: !!issue.epic,
        ...issueStats.aggregate,
      };

      const redact = () =>
        privateIssues.push({
          ...sharedProperties,
          private: true,
          issueId: issue.id,
          milestone: issue.milestone ? PRIVATE_MILESTONE : null,
        } satisfies z.infer<typeof privateIssueSchema>);

      // `isIssuePrivate` already fails closed on a missing project; the redundant test narrows it below.
      if (isPrivate || !project) {
        this.logger.safe(`Marking issue ${loggableRef(project?.fullPath)} ${issue.id} as private: ${reason}`);
        redact();
        continue;
      }

      const group = project.group;
      if (issue.confidential || project.visibility !== 'public' || (group && group.visibility !== 'public')) {
        this.logger.safe(`Marking issue ${project.fullPath} ${issue.id} as private: raw visibility facts`);
        redact();
        continue;
      }

      publicIssues.push({
        ...sharedProperties,
        ...issueStats.itemised,
        private: isPrivate,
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
      });
    }

    return {
      publicIssues,
      privateIssues,
    };
  }

  async #isIssuePrivate(issue: Issue & { project?: Project }): Promise<{ isPrivate: boolean; reason: string }> {
    return isIssuePrivate(
      {
        projectPath: issue.project?.fullPath,
        groupPath: issue.project?.group?.fullPath,
        confidential: issue.confidential,
      },
      this.projectInfoClient,
      this.groupInfoClient,
    );
  }
}

/**
 * Check if an issue is private based on its project and group settings.
 * Reusable method for both the ETL and the network graph.
 * TODO: Move to a shared location.
 */
export const isIssuePrivate = async (
  issueData: {
    projectPath?: string | null;
    groupPath?: string | null;
    confidential: boolean;
  },
  projectInfoClient: ProjectInfoClient,
  groupInfoClient: GroupInfoClient,
) => {
  if (!issueData.projectPath) return { isPrivate: true, reason: 'No project' };
  const projectInfo = await projectInfoClient.projectPublicSettings(issueData.projectPath, 'fullPath');
  if (issueData.confidential) {
    return { isPrivate: true, reason: 'Issue is confidential' };
  }
  if (!projectInfo.projectPublic) {
    return { isPrivate: true, reason: 'Project is not public' };
  }
  if (!projectInfo.issuesPublic) {
    return { isPrivate: true, reason: 'Issues are not public' };
  }
  let groupVisibilitySettings: { isVisible: boolean; reason: string } | undefined;
  if (issueData.groupPath) {
    groupVisibilitySettings = await groupInfoClient.isGroupVisible(issueData.groupPath, 'fullPath');
  }
  if (groupVisibilitySettings && !groupVisibilitySettings.isVisible) {
    return { isPrivate: true, reason: groupVisibilitySettings.reason };
  }
  return { isPrivate: false, reason: 'Issue is public' };
};
