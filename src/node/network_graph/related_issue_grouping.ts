import { handleProjectGid } from '../projects/project_info';
import type { LinkedIssue } from './queries/linked_issues';
import type { GitLabRelatedIssue } from './queries/related_issues_fetch';

export const groupRelatedIssuesByProject = (
  issues: GitLabRelatedIssue[],
): { byProjectGid: Map<string, GitLabRelatedIssue[]>; skipped: GitLabRelatedIssue[] } => {
  const byProjectGid = new Map<string, GitLabRelatedIssue[]>();
  const skipped: GitLabRelatedIssue[] = [];

  for (const issue of issues) {
    if (issue.project_id === null || issue.project_id === undefined) {
      skipped.push(issue);
      continue;
    }

    const [projectGid] = handleProjectGid(issue.project_id);
    const existing = byProjectGid.get(projectGid);
    if (existing) {
      existing.push(issue);
    } else {
      byProjectGid.set(projectGid, [issue]);
    }
  }

  return { byProjectGid, skipped };
};

export const issueNodeGid = (issue: Pick<GitLabRelatedIssue, 'id'>): string => `gid://gitlab/Issue/${issue.id}`;

/**
 * Three clauses, each dropping something the graph must not draw: a link type other than
 * `relates_to`, because the edge is rendered undirected; a target that is not an issue, since
 * epics and tasks share the issue id space and would key a node that means something else; and a
 * target the graph does not already hold, so no edge dangles and no new object is disclosed.
 */
export const linkedIssueIdsFromLinks = (
  links: LinkedIssue[],
  selfIssueGid: string,
  isIssueInGraph: (issueGid: string) => boolean,
): string[] => {
  const linkedIssueIds = new Set<string>();

  for (const link of links) {
    if (link.link_type !== 'relates_to' || link.issue_type !== 'issue') {
      continue;
    }
    const issueGid = issueNodeGid(link);
    if (issueGid !== selfIssueGid && isIssueInGraph(issueGid)) {
      linkedIssueIds.add(issueGid);
    }
  }

  return Array.from(linkedIssueIds);
};
