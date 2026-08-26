import { describe, expect, it } from "vitest";
import { mean, median, mergeRequestDurationsInHours } from "./mergeRequestDurations";

const mr = (createdAt: string | null, mergedAt: string | null) => ({ createdAt, mergedAt });

const set = (publicMergeRequests: unknown[], privateMergeRequests: unknown[] = []) =>
	// The function reads only the two timestamps, so records are partial.
	({ publicMergeRequests, privateMergeRequests }) as never;

describe("mergeRequestDurationsInHours", () => {
	it("measures from opening to merge", () => {
		const durations = mergeRequestDurationsInHours(set([mr("2026-03-01T00:00:00Z", "2026-03-02T12:00:00Z")]));

		expect(durations).toEqual([36]);
	});

	it("includes private merge requests, so both panels quote one population", () => {
		const durations = mergeRequestDurationsInHours(
			set([mr("2026-03-01T00:00:00Z", "2026-03-01T02:00:00Z")], [mr("2026-03-01T00:00:00Z", "2026-03-01T04:00:00Z")]),
		);

		expect(durations).toEqual([2, 4]);
	});

	it("keeps merge requests that took longer than a month", () => {
		// A 30-day cap used to drop these silently, so the count under-reported and
		// anyone with long-running work saw a figure computed on a subset.
		const durations = mergeRequestDurationsInHours(set([mr("2026-01-01T00:00:00Z", "2026-04-01T00:00:00Z")]));

		expect(durations).toHaveLength(1);
		expect(durations[0]).toBeGreaterThan(720);
	});

	it("omits a merge request that has not merged rather than counting it as zero", () => {
		const durations = mergeRequestDurationsInHours(set([mr("2026-03-01T00:00:00Z", null)]));

		expect(durations).toEqual([]);
	});

	it("keeps a merge request merged in the same instant it was opened", () => {
		// Zero is a real duration. Dropping it would understate the count and pull
		// the mean up — the same mistake the removed 30-day cap made at the far end.
		const durations = mergeRequestDurationsInHours(set([mr("2026-03-01T00:00:00Z", "2026-03-01T00:00:00Z")]));

		expect(durations).toEqual([0]);
	});

	it("omits a merge recorded before the opening it belongs to", () => {
		const durations = mergeRequestDurationsInHours(set([mr("2026-03-02T00:00:00Z", "2026-03-01T00:00:00Z")]));

		expect(durations).toEqual([]);
	});

	it("returns durations in ascending order", () => {
		const durations = mergeRequestDurationsInHours(
			set([
				mr("2026-03-01T00:00:00Z", "2026-03-04T00:00:00Z"),
				mr("2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z"),
				mr("2026-03-01T00:00:00Z", "2026-03-03T00:00:00Z"),
			]),
		);

		expect(durations).toEqual([24, 48, 72]);
	});
});

describe("median", () => {
	it("takes the middle value of an odd count", () => {
		expect(median([1, 2, 30])).toBe(2);
	});

	it("interpolates an even count, so two panels agree on the figure", () => {
		expect(median([1, 2, 3, 4])).toBe(2.5);
	});

	it("is zero for no data", () => {
		expect(median([])).toBe(0);
	});
});

describe("mean", () => {
	it("averages", () => {
		expect(mean([1, 2, 3, 4])).toBe(2.5);
	});

	it("is not dragged by outliers the way a median is not", () => {
		// Kept as a reminder of why the two figures differ: this is the whole
		// explanation for a mean of 286 hours beside a median of 2.
		expect(mean([1, 2, 3, 1000])).toBeGreaterThan(median([1, 2, 3, 1000]));
	});

	it("is zero for no data", () => {
		expect(mean([])).toBe(0);
	});
});
