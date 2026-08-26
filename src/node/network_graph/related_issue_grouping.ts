import { handleProjectGid } from "../projects/project_info";
import type { GitLabRelatedIssue } from "./queries/related_issues_fetch";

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

export const issueNodeGid = (issue: Pick<GitLabRelatedIssue, "id">): string => `gid://gitlab/Issue/${issue.id}`;
