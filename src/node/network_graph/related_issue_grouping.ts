import { handleProjectGid } from "../projects/project_info";
import type { GitLabRelatedIssue } from "./queries/related_issues_fetch";

/**
 * Group related issues by the project they belong to, and report any that cannot
 * be placed.
 *
 * Pulled out of the network graph processor so the skip has somewhere to be
 * tested. The processor's own methods are `#`-private and reachable only through
 * `extract()`, which would mean standing up the entire fetch sequence — three
 * file reads and several GraphQL shapes — to exercise four lines. A test written
 * that way breaks whenever the call order changes, for reasons unrelated to what
 * it is checking.
 *
 * The REST response is unvalidated, so `project_id` is not guaranteed to be
 * there. It used to be typed as though it were, and `handleProjectGid(undefined)`
 * threw — fatally, because the network graph processor has no `try`/`catch` and
 * the throw escaped past every other processor's completed work.
 */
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

/**
 * The gid for an issue node in the graph.
 *
 * Exists because the two places that build these disagreed: one produced
 * `gid://gitlab/Issue/<n>` and the other `gid://gitlab/Project/<n>`, so edges
 * added on the second path pointed at nodes that do not exist and vanished when
 * the graph was drawn. One function, so they cannot drift again.
 */
export const issueNodeGid = (issue: Pick<GitLabRelatedIssue, "id">): string => `gid://gitlab/Issue/${issue.id}`;
