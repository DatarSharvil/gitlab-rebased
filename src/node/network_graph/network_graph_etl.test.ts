import { describe, expect, it } from "vitest";
import {
	networkGraphIssueSchema,
	privateNetworkGraphEpicSchema,
	privateNetworkGraphIssueSchema,
	privateNetWorkGraphMRSchema,
} from "../../shared/GitLabNetworkSchema";
import { isIssuePrivate } from "../issues/issue_etl";
import { permissiveDependencies } from "../testing/etl_harness";
import { gitLabNetworkSchema } from "./network_graph_etl";

/**
 * The publishability invariant, for the network graph.
 *
 * > A record in a public bucket carries no field whose raw API value indicates
 * > restricted visibility, and no field sourced from an object whose visibility
 * > was never checked.
 *
 * The graph's node types are a discriminated union on `isPrivate`, so here the
 * invariant reads: a private node carries an id and its edges, and nothing a
 * reader could not already see. The suite pins that at the schema, which is what
 * `ETLProcessor.validate()` enforces before anything is written.
 */

const aPrivateIssueNode = () => ({
	id: "gid://gitlab/Issue/100",
	isPrivate: true as const,
	isDirectlyRelatedToUser: true,
	projectGid: "gid://gitlab/Project/1",
	issueType: ["NA" as const],
	epicId: undefined,
	projectGroupId: null,
	linkedIssueIds: [],
});

const aPrivateEpicNode = () => ({
	id: "gid://gitlab/Epic/100",
	isPrivate: true as const,
	isDirectlyRelatedToUser: true,
	groupId: "gid://gitlab/Group/1",
	parentId: undefined,
	epicType: ["NA" as const],
});

const aPrivateMRNode = () => ({
	id: "gid://gitlab/MergeRequest/100",
	isPrivate: true as const,
	isDirectlyRelatedToUser: true,
	projectGid: "gid://gitlab/Project/1",
	issueIds: [],
	authorUsername: "author",
	reviewerUsernames: [],
	mrType: ["Unrelated" as const],
	projectGroupId: null,
});

describe("private network graph nodes", () => {
	it("accept the shape the processor builds", () => {
		expect(privateNetworkGraphIssueSchema.safeParse(aPrivateIssueNode()).success).toBe(true);
		expect(privateNetworkGraphEpicSchema.safeParse(aPrivateEpicNode()).success).toBe(true);
		expect(privateNetWorkGraphMRSchema.safeParse(aPrivateMRNode()).success).toBe(true);
	});

	it("reject an issue node carrying a title, URL or project path", () => {
		for (const content of [
			{ title: "A confidential issue title" },
			{ webUrl: "https://gitlab.example.com/closed-group/closed-project/-/issues/1" },
			{ projectFullPath: "closed-group/closed-project" },
			{ projectName: "Closed Project" },
		]) {
			const result = privateNetworkGraphIssueSchema.safeParse({ ...aPrivateIssueNode(), ...content });
			expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
		}
	});

	it("reject an epic node carrying a title, URL or group path", () => {
		for (const content of [
			{ title: "A confidential epic title" },
			{ webUrl: "https://gitlab.example.com/groups/closed-group/-/epics/1" },
			{ groupFullPath: "closed-group" },
		]) {
			const result = privateNetworkGraphEpicSchema.safeParse({ ...aPrivateEpicNode(), ...content });
			expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
		}
	});

	it("reject a merge request node carrying a title, URL or project path", () => {
		for (const content of [
			{ title: "A restricted merge request title" },
			{ webUrl: "https://gitlab.example.com/closed-group/closed-project/-/merge_requests/1" },
			{ projectFullPath: "closed-group/closed-project" },
		]) {
			const result = privateNetWorkGraphMRSchema.safeParse({ ...aPrivateMRNode(), ...content });
			expect(result.success, `expected ${Object.keys(content)[0]} to be rejected`).toBe(false);
		}
	});

	it("are not rescued by the union picking the public branch instead", () => {
		// A private node carrying a title must not validate as *anything*. The
		// discriminant is `isPrivate`, so the union has no public branch to fall
		// back to.
		const result = networkGraphIssueSchema.safeParse({
			...aPrivateIssueNode(),
			title: "A confidential issue title",
		});
		expect(result.success).toBe(false);
	});
});

describe("gitLabNetworkSchema", () => {
	it("fails the whole graph when one private node carries content", () => {
		// This is the schema ETLProcessor.validate() runs, so a failure here is the
		// run throwing before load() writes anything.
		const result = gitLabNetworkSchema.safeParse({
			epics: [],
			issues: [{ ...aPrivateIssueNode(), title: "A confidential issue title" }],
			mergeRequests: [],
		});
		expect(result.success).toBe(false);
	});
});

describe("isIssuePrivate", () => {
	it("marks a confidential issue private even in a fully public project", async () => {
		// The graph feeds this classifier a `confidential` flag copied from records
		// it ingests. This is the contract that makes copying the real flag rather
		// than a hardcoded one load-bearing.
		const { projectInfoClient, groupInfoClient } = permissiveDependencies();

		const verdict = await isIssuePrivate(
			{ projectPath: "open-group/open-project", groupPath: "open-group", confidential: true },
			projectInfoClient,
			groupInfoClient,
		);

		expect(verdict.isPrivate).toBe(true);
		expect(verdict.reason).toBe("Issue is confidential");
	});

	it("fails closed when there is no project to check", async () => {
		const { projectInfoClient, groupInfoClient } = permissiveDependencies();

		const verdict = await isIssuePrivate(
			{ projectPath: null, groupPath: null, confidential: false },
			projectInfoClient,
			groupInfoClient,
		);

		expect(verdict.isPrivate).toBe(true);
	});
});
