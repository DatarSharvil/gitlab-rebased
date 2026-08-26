import { describe, expect, it } from "vitest";
import { groupRelatedIssuesByProject, issueNodeGid } from "./related_issue_grouping";
import type { GitLabRelatedIssue } from "./queries/related_issues_fetch";

const relatedIssue = (id: number, projectId: number | null | undefined): GitLabRelatedIssue =>
	({ id, iid: id, project_id: projectId, confidential: false }) as GitLabRelatedIssue;

describe("groupRelatedIssuesByProject", () => {
	it("groups issues under their project gid", () => {
		const { byProjectGid, skipped } = groupRelatedIssuesByProject([
			relatedIssue(1, 100),
			relatedIssue(2, 100),
			relatedIssue(3, 200),
		]);

		expect(skipped).toEqual([]);
		expect([...byProjectGid.keys()]).toEqual(["gid://gitlab/Project/100", "gid://gitlab/Project/200"]);
		expect(byProjectGid.get("gid://gitlab/Project/100")).toHaveLength(2);
	});

	it("skips an issue with no project id instead of throwing", () => {
		// This used to throw out of a processor with no try/catch, ending the run
		// after every other processor had finished its work.
		const issues = [relatedIssue(1, 100), relatedIssue(2, undefined), relatedIssue(3, null)];

		expect(() => groupRelatedIssuesByProject(issues)).not.toThrow();

		const { byProjectGid, skipped } = groupRelatedIssuesByProject(issues);

		expect(skipped.map((issue) => issue.id)).toEqual([2, 3]);
		expect(byProjectGid.get("gid://gitlab/Project/100")).toHaveLength(1);
	});

	it("keeps the usable issues when one is unusable", () => {
		const { byProjectGid } = groupRelatedIssuesByProject([relatedIssue(1, undefined), relatedIssue(2, 300)]);

		expect(byProjectGid.get("gid://gitlab/Project/300")).toHaveLength(1);
	});

	it("has nothing to do with an empty response", () => {
		const { byProjectGid, skipped } = groupRelatedIssuesByProject([]);

		expect(byProjectGid.size).toBe(0);
		expect(skipped).toEqual([]);
	});
});

describe("issueNodeGid", () => {
	it("builds an Issue gid, not a Project one", () => {
		// The two sites that build these disagreed: one produced an Issue gid and
		// the other a Project gid, so edges from the second pointed at nodes that do
		// not exist and were dropped when the graph was drawn.
		expect(issueNodeGid({ id: 42 })).toBe("gid://gitlab/Issue/42");
		expect(issueNodeGid({ id: 42 })).not.toContain("Project");
	});
});
