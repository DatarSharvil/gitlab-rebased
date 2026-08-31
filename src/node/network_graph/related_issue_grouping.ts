import { handleProjectGid } from '../projects/project_info';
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

// linkedWorkItems returns gid://gitlab/WorkItem/N while the graph keys issues by gid://gitlab/Issue/N.
// An issue work item shares its id with the issue, so only the type segment differs.
export const workItemGidToIssueGid = (workItemGid: string): string | undefined => {
  const match = /^gid:\/\/gitlab\/WorkItem\/(\d+)$/.exec(workItemGid);
  return match ? `gid://gitlab/Issue/${match[1]}` : undefined;
};

export interface LinkedWorkItemNode {
  linkType: string;
  workItem: { id: string; workItemType: { name: string } };
}

export const linkedIssueIdsFromWorkItems = (
  nodes: LinkedWorkItemNode[],
  selfIssueGid: string,
  isIssueInGraph: (issueGid: string) => boolean,
): string[] => {
  const linkedIssueIds = new Set<string>();

  for (const node of nodes) {
    if (node.linkType !== 'relates_to' || node.workItem.workItemType.name !== 'Issue') {
      continue;
    }
    const issueGid = workItemGidToIssueGid(node.workItem.id);
    if (issueGid && issueGid !== selfIssueGid && isIssueInGraph(issueGid)) {
      linkedIssueIds.add(issueGid);
    }
  }

  return Array.from(linkedIssueIds);
};
