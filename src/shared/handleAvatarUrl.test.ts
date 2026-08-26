import { describe, expect, it } from "vitest";
import { formatAvatarUrl } from "./handleAvatarUrl";

describe("formatAvatarUrl", () => {
	it("prepends gitlab.com to a relative path when no instance is given", () => {
		expect(formatAvatarUrl("/uploads/-/system/user/avatar/1/avatar.png")).toBe(
			"https://gitlab.com/uploads/-/system/user/avatar/1/avatar.png",
		);
	});

	it("prepends the instance to a relative path when one is given", () => {
		expect(formatAvatarUrl("/uploads/-/system/user/avatar/1/avatar.png", "https://gitlab.example.com")).toBe(
			"https://gitlab.example.com/uploads/-/system/user/avatar/1/avatar.png",
		);
	});

	it("leaves a self-hosted absolute URL alone", () => {
		// The reported defect: a self-hosted instance returns an absolute URL, and
		// the browser call sites pass no instanceUrl, so it used to be concatenated
		// onto gitlab.com.
		const absolute = "https://gitlab.example.com/uploads/-/system/user/avatar/666/avatar.png";

		expect(formatAvatarUrl(absolute)).toBe(absolute);
		expect(formatAvatarUrl(absolute, "https://gitlab.example.com")).toBe(absolute);
	});

	it("leaves an absolute URL alone even when it belongs to a different host than the instance", () => {
		const absolute = "https://cdn.example.net/avatar.png";

		expect(formatAvatarUrl(absolute, "https://gitlab.example.com")).toBe(absolute);
	});

	it("leaves Gravatar and gitlab.com URLs alone", () => {
		const gravatar = "https://secure.gravatar.com/avatar/abc123";
		const dotCom = "https://gitlab.com/uploads/-/system/user/avatar/1/avatar.png";

		expect(formatAvatarUrl(gravatar)).toBe(gravatar);
		expect(formatAvatarUrl(dotCom)).toBe(dotCom);
	});

	it("leaves a plain-http absolute URL alone", () => {
		const insecure = "http://gitlab.internal/uploads/avatar.png";

		expect(formatAvatarUrl(insecure)).toBe(insecure);
	});

	it("returns null for a user with no avatar", () => {
		expect(formatAvatarUrl(null)).toBeNull();
		expect(formatAvatarUrl(null, "https://gitlab.example.com")).toBeNull();
	});
});
