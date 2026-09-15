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

export const linkedIssueIdsFromLinks = (
  links: LinkedIssue[],
  selfIssueGid: string,
  isIssueInGraph: (issueGid: string) => boolean,
): string[] => {
  const linkedIssueIds = new Set<string>();

  for (const link of links) {
    // The edge is rendered undirected, and epics and tasks share the issue id space.
    if (link.link_type !== 'relates_to' || link.issue_type !== 'issue') {
      continue;
    }
    const issueGid = issueNodeGid(link);
    // A target the graph does not hold would dangle, and disclose an object nothing else published.
    if (issueGid !== selfIssueGid && isIssueInGraph(issueGid)) {
      linkedIssueIds.add(issueGid);
    }
  }

  return Array.from(linkedIssueIds);
};
