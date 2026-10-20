import type { z } from 'zod';
import { theYear } from '~/shared/years';
import { CONNECTION_PAGE, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import type { ProjectInfo } from '../projects/project_info';
import type { Lookup } from '../publishability/verdicts';
import { askedByProject, BY_IID, ISSUE_BATCH, type ProjectQuery } from '../run/batching';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import { ISSUES, type issuesSchema, type UniqueIssue } from './issue_bucketing';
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

type Role = 'Authored' | 'Assigned';

const projectOf = (project: ProjectInfo): Project => ({
  id: project.projectId,
  name: project.name,
  fullPath: project.fullPath,
  visibility: project.visibility,
  group: project.group,
});

interface IssueInProject {
  id: string;
  iid: string;
  projectFullPath: string;
}

export class IssueETLProcessor extends ETLProcessor<UniqueIssue[], z.infer<typeof issuesSchema>> {
  readonly takes = ['probed_capabilities'] as const;

  readonly gathers = 'issues' as const;

  readonly #lookup: Pick<Lookup, 'projects'>;

  constructor(options: ETLProcessorOptions & { lookup: Pick<Lookup, 'projects'> }) {
    super(options);
    this.#lookup = options.lookup;
  }

  protected async extract(): Promise<UniqueIssue[]> {
    const walked = await Promise.all([this.#walk('Authored'), this.#walk('Assigned')]);
    const unique = new Map<string, UniqueIssue>();
    for (const [at, role] of (['Authored', 'Assigned'] as const).entries()) {
      for (const issue of walked[at]) {
        const held = unique.get(issue.id) ?? { ...issue, issueTypes: [] };
        held.issueTypes.push(role);
        unique.set(issue.id, held);
      }
    }

    const issues = [...unique.values()];
    const projects = await this.#lookup.projects(issues.map((issue) => issue.projectId));
    const reached = issues.map((issue, at) => this.#inProject(issue, projects[at]));
    const comments = await this.#commentsByProject(reached);

    return reached.map((issue) => ({ ...issue, notes: { nodes: comments.get(issue.id) ?? [] } }));
  }

  async #walk(type: Role): Promise<Issue[]> {
    const query = (type === 'Authored' ? issueAuthoredQuery : issueAssignedQuery)(this.take('probed_capabilities'));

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

  #inProject(issue: UniqueIssue, project: ProjectInfo | undefined): UniqueIssue {
    if (!project) {
      this.logger.warning(`No project found for ID ${this.logger.ref(issue.projectId)}; redacting the issue`);
    }

    return { ...issue, project: project && projectOf(project) };
  }

  readonly #comments: ProjectQuery<IssueInProject, IssueNotesResponse, IssueComments> = {
    atOnce: ISSUE_BATCH,
    projectOf: ({ projectFullPath }) => projectFullPath,
    ask: (fullPath, iids) => ({ query: issueNotesQuery, variables: { fullPath, iids } satisfies IssueNotesQuery }),
    read: ({ project }) => project && (project.issues?.nodes ?? []),
    matchedBy: BY_IID,
    pageAfterATimeout: (fullPath, iid) => this.#pagedComments(fullPath, iid),
  };

  async #commentsByProject(issues: UniqueIssue[]): Promise<Map<string, IssueNote[]>> {
    const asked = new Map<string, IssueInProject>();
    for (const issue of issues) {
      const projectFullPath = issue.project?.fullPath;
      if (projectFullPath !== undefined) {
        asked.set(issue.id, { id: issue.id, iid: issue.iid, projectFullPath });
      }
    }

    const answered = await askedByProject(this.asking, this.#comments, asked.values());
    const comments = await Promise.all([...answered].map(([issue, found]) => this.#commentsOf(issue, found)));

    return new Map(comments.filter((entry): entry is [string, IssueNote[]] => entry !== undefined));
  }

  async #pagedComments(fullPath: string, iid: string): Promise<IssueComments> {
    const nodes = await this.client.drainConnection<IssueCommentsResponse, IssueNote>(
      issueCommentsQuery,
      { fullPath, iid } satisfies IssueCommentsQuery,
      (response) => response.project?.issue?.notes,
      PAGE_AFTER_A_TIMEOUT,
    );

    return { iid, notes: wholeConnection(nodes) };
  }

  async #commentsOf(
    issue: IssueInProject,
    answered: IssueComments | undefined,
  ): Promise<[string, IssueNote[]] | undefined> {
    const found = this.reachable(answered);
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

  protected async transform(data: UniqueIssue[]): Promise<z.infer<typeof issuesSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(data, ISSUES);

    return {
      publicIssues: publicBucket,
      privateIssues: privateBucket,
    };
  }
}
