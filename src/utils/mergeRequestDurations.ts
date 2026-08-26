import type { z } from "zod";
import type { mergeRequestsSchema } from "../node/merge_request/merge_request_etl";

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

/**
 * Open-to-merge durations in hours, ascending, for every merged merge request in
 * the set — public and private.
 *
 * One population, so a mean quoted on one page and a median quoted on another
 * describe the same merge requests and can be reconciled. They previously could
 * not: one excluded private work and applied no cap, the other included private
 * work and silently dropped anything over 30 days.
 *
 * A merge request that has not merged has no duration and is absent — that is
 * the only exclusion. One merged in the same instant it was opened has a
 * duration of zero, which is a real answer and is included; dropping it would
 * understate the count and pull the mean up, which is the mistake the removed
 * 30-day cap was making at the other end of the range.
 *
 * A negative duration would mean the API reported a merge before the opening it
 * belongs to. There is nothing sensible to do with that, so it is excluded.
 */
export const mergeRequestDurationsInHours = (mergeRequests: MergeRequests): number[] => {
	const durations: number[] = [];

	for (const mr of [...mergeRequests.publicMergeRequests, ...mergeRequests.privateMergeRequests]) {
		if (!mr.createdAt || !mr.mergedAt) {
			continue;
		}
		const hours = (new Date(mr.mergedAt).getTime() - new Date(mr.createdAt).getTime()) / (1000 * 60 * 60);
		if (hours >= 0) {
			durations.push(hours);
		}
	}

	return durations.sort((a, b) => a - b);
};

export const mean = (sorted: number[]): number =>
	sorted.length === 0 ? 0 : sorted.reduce((total, value) => total + value, 0) / sorted.length;

/** Interpolates on an even count, so two panels quoting a median agree on it. */
export const median = (sorted: number[]): number => {
	if (sorted.length === 0) {
		return 0;
	}
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};
