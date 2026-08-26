import type { z } from "zod";
import type { mergeRequestsSchema } from "../node/merge_request/merge_request_etl";

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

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

export const median = (sorted: number[]): number => {
    if (sorted.length === 0) {
        return 0;
    }
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};
