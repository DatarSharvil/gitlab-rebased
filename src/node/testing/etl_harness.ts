import { vi } from "vitest";
import { GitLabApiClient } from "../client";
import type { ETLConfig } from "../config";
import { GroupInfoClient } from "../groups/group_info_client";
import { Logger } from "../logger";
import { ProjectInfoClient } from "../projects/project_info_client";

/**
 * Test scaffolding for the publishability invariant suites.
 *
 * The processors under test are constructed with *real* `ProjectInfoClient` and
 * `GroupInfoClient` instances so that the production classification code runs
 * unmodified. Only the two visibility lookups are stubbed, and they are stubbed
 * to the most permissive answer possible — "everything is public".
 *
 * That is deliberate: it removes visibility lookups as an explanation for a
 * record landing in the private bucket. Anything the suites still classify as
 * restricted is restricted because of a raw fact on the record itself, which is
 * exactly the property the invariant is about.
 */

/** A logger that keeps test output readable. */
class SilentLogger extends Logger {
	override info(): void {}
	override success(): void {}
	override warning(): void {}
	override error(): void {}
	override debug(): void {}
	override safe(): void {}
	override pastel(): void {}
}

export const testConfig = (overrides: Partial<ETLConfig> = {}): ETLConfig => ({
	token: "test-token",
	instanceUrl: "https://gitlab.example.com",
	username: "test-user",
	year: 2026,
	outputPath: "tmp",
	projectPath: "test-group/test-project",
	...overrides,
});

export interface ETLDependencies {
	client: GitLabApiClient;
	logger: Logger;
	config: ETLConfig;
	saveToDisk: false;
	projectInfoClient: ProjectInfoClient;
	groupInfoClient: GroupInfoClient;
}

/**
 * Build processor dependencies whose visibility lookups answer "fully public"
 * for every project and group.
 */
export const permissiveDependencies = (overrides: Partial<ETLConfig> = {}): ETLDependencies => {
	const config = testConfig(overrides);
	const logger = new SilentLogger();
	const client = new GitLabApiClient(config.token, config.instanceUrl, logger);

	// No test in these suites reaches the network. Fail loudly if one starts to.
	vi.spyOn(client, "fetchGql").mockRejectedValue(new Error("unexpected GraphQL call in a publishability test"));
	vi.spyOn(client, "fetchRest").mockRejectedValue(new Error("unexpected REST call in a publishability test"));

	const projectInfoClient = new ProjectInfoClient(client, logger, config);
	vi.spyOn(projectInfoClient, "projectPublicSettings").mockResolvedValue({
		projectPublic: true,
		mrsPublic: true,
		issuesPublic: true,
	});

	const groupInfoClient = new GroupInfoClient(client, logger, config);
	vi.spyOn(groupInfoClient, "isGroupVisible").mockResolvedValue({
		isVisible: true,
		reason: "stubbed public in tests",
	});

	return { client, logger, config, saveToDisk: false, projectInfoClient, groupInfoClient };
};

/**
 * Collect every string a published record carries, at any depth, so a suite can
 * assert that a restricted record's content appears nowhere in public output.
 *
 * Clause 2 of the invariant is about fields sourced from unchecked objects, and
 * those hide inside nested arrays. A shallow key check would miss them.
 */
export const collectStrings = (value: unknown): string[] => {
	if (typeof value === "string") {
		return [value];
	}
	if (Array.isArray(value)) {
		return value.flatMap(collectStrings);
	}
	if (value !== null && typeof value === "object") {
		return Object.values(value).flatMap(collectStrings);
	}
	return [];
};
