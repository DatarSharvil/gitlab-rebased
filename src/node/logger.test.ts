import { afterEach, describe, expect, it } from "vitest";
import { loggableRef } from "./logger";

/**
 * A CI job log on a public project is world-readable, and this tool is designed
 * to be forked and run in one. Anything interpolated into a log line is
 * therefore published, so the identifiers that name a user's work are withheld
 * there.
 */

const originalCI = process.env.CI;

afterEach(() => {
	if (originalCI === undefined) {
		delete process.env.CI;
	} else {
		process.env.CI = originalCI;
	}
});

describe("loggableRef", () => {
	it("withholds a project path under CI", () => {
		process.env.CI = "true";

		expect(loggableRef("closed-group/closed-project")).toBe("<withheld>");
	});

	it("keeps the path outside CI, where the log is the developer's own", () => {
		delete process.env.CI;

		expect(loggableRef("closed-group/closed-project")).toBe("closed-group/closed-project");
	});

	it("withholds numeric and gid references too", () => {
		process.env.CI = "true";

		expect(loggableRef(42)).toBe("<withheld>");
		expect(loggableRef("gid://gitlab/Group/7")).toBe("<withheld>");
	});

	it("names the absence rather than printing undefined", () => {
		delete process.env.CI;

		expect(loggableRef(undefined)).toBe("unknown");
		expect(loggableRef(null)).toBe("unknown");
	});
});
