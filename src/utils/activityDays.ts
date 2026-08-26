import type { z } from "zod";
import type { epicsSchema } from "../node/epics/epics_etl";
import type { issuesSchema } from "../node/issues/issue_etl";
import type { mergeRequestsSchema } from "../node/merge_request/merge_request_etl";

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;

export interface ActivitySources {
	authoredMergeRequests: MergeRequests;
	reviewedMergeRequests: MergeRequests;
	issues: Issues;
	epics?: Epics;
}

/**
 * Weights only affect how dark a day appears on the contribution heatmap. They
 * carry no meaning anywhere else and no total derived from them is presented as
 * a count of anything.
 */
const WEIGHT = {
	authoredOpened: 2,
	authoredMerged: 3,
	reviewedOpened: 1,
	issueOpened: 1,
	issueClosed: 2,
	epicOpened: 2,
	epicClosed: 3,
} as const;

/**
 * The days the user was active during the reported year, keyed `YYYY-MM-DD`,
 * valued by heatmap weight.
 *
 * This is the single definition of "active day". There were three, and they
 * disagreed on which datasets counted, which timestamps counted, and whether
 * private work counted — so one page reported 139 active days and another
 * reported 196 for the same year, both labelled the same way.
 *
 * A day counts if, on it, the user:
 *
 * - opened or merged a merge request they authored
 * - had a merge request they reviewed opened for them
 * - opened or closed an issue
 * - opened or closed an epic
 *
 * **Private work counts.** The date is not the private part: a date is precisely
 * the kind of aggregate a private record is allowed to carry, and excluding it
 * would under-report the activity of anyone who mostly works in private
 * projects.
 *
 * **Only days inside the reported year count.** A merge request opened in
 * December and merged in January belongs to one year at each end, not to both at
 * both. Without this, the count could exceed the 365 it was being divided by.
 */
export const activityDays = (sources: ActivitySources, year: string | number): Map<string, number> => {
	const prefix = `${Number(year)}-`;
	const days = new Map<string, number>();

	const add = (timestamp: string | null | undefined, weight: number): void => {
		if (!timestamp) {
			return;
		}
		const day = timestamp.split("T")[0];
		if (!day.startsWith(prefix)) {
			return;
		}
		days.set(day, (days.get(day) ?? 0) + weight);
	};

	const { authoredMergeRequests, reviewedMergeRequests, issues, epics } = sources;

	for (const mr of [...authoredMergeRequests.publicMergeRequests, ...authoredMergeRequests.privateMergeRequests]) {
		add(mr.createdAt, WEIGHT.authoredOpened);
		add(mr.mergedAt, WEIGHT.authoredMerged);
	}

	for (const mr of [...reviewedMergeRequests.publicMergeRequests, ...reviewedMergeRequests.privateMergeRequests]) {
		add(mr.createdAt, WEIGHT.reviewedOpened);
	}

	for (const issue of [...issues.publicIssues, ...issues.privateIssues]) {
		add(issue.createdAt, WEIGHT.issueOpened);
		add(issue.closedAt, WEIGHT.issueClosed);
	}

	for (const epic of [...(epics?.publicEpics ?? []), ...(epics?.privateEpics ?? [])]) {
		add(epic.createdAt, WEIGHT.epicOpened);
		add(epic.closedAt, WEIGHT.epicClosed);
	}

	return days;
};

/** How many days of the reported year the user was active. */
export const activeDayCount = (sources: ActivitySources, year: string | number): number =>
	activityDays(sources, year).size;

/** Days in the reported year, so a percentage of the year is not off by one in a leap year. */
export const daysInYear = (year: string | number): number => {
	const y = Number(year);
	return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
};
