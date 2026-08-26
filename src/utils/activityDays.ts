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

const WEIGHT = {
    authoredOpened: 2,
    authoredMerged: 3,
    reviewedOpened: 1,
    issueOpened: 1,
    issueClosed: 2,
    epicOpened: 2,
    epicClosed: 3,
} as const;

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

export const activeDayCount = (sources: ActivitySources, year: string | number): number =>
    activityDays(sources, year).size;

export const daysInYear = (year: string | number): number => {
    const y = Number(year);
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
};
