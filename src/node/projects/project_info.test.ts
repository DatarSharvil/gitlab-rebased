import { describe, expect, it } from "vitest";
import { handleProjectGid } from "./project_info";

describe("handleProjectGid", () => {
	it("builds a gid from a numeric id", () => {
		expect(handleProjectGid(278964)).toEqual(["gid://gitlab/Project/278964", 278964]);
	});

	it("builds a gid from a numeric string", () => {
		expect(handleProjectGid("278964")).toEqual(["gid://gitlab/Project/278964", 278964]);
	});

	it("passes an existing gid through and extracts its number", () => {
		expect(handleProjectGid("gid://gitlab/Project/278964")).toEqual(["gid://gitlab/Project/278964", 278964]);
	});

	it("rejects a blank string rather than treating it as project 0", () => {
		// Number("") and Number(" ") are both 0, so these used to produce a
		// confident-looking gid pointing at a project that does not exist.
		expect(() => handleProjectGid("")).toThrow();
		expect(() => handleProjectGid("   ")).toThrow();
	});

	it("rejects a non-numeric string", () => {
		expect(() => handleProjectGid("gitlab-org/gitlab")).toThrow();
	});

	it("rejects a fractional id", () => {
		expect(() => handleProjectGid("12.5")).toThrow();
	});
});
