import { type MergeRequestBuckets, population } from '../projections/population';

/** The two timestamps a duration is the difference of, which is every field this reads. */
export type MergeRequestDurationSource = MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;

export const mergeRequestDurationsInHours = (mergeRequests: MergeRequestDurationSource): number[] => {
  const durations: number[] = [];

  for (const mr of population(mergeRequests)) {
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

/** The one field a review time is read off. A private record carries it: a duration is an aggregate. */
export interface ReviewedMergeRequest {
  reviewDurationSeconds: number;
}

/**
 * The duration the CLI already measured, in the units and the order `mean` and `median` read.
 * Mapped rather than sorted in place, so the records a panel is listing keep the order it listed
 * them in.
 */
export const reviewDurationsInHours = (mergeRequests: ReviewedMergeRequest[]): number[] =>
  mergeRequests.map((mr) => mr.reviewDurationSeconds / 3600).sort((a, b) => a - b);

export const mean = (sorted: number[]): number =>
  sorted.length === 0 ? 0 : sorted.reduce((total, value) => total + value, 0) / sorted.length;

export const median = (sorted: number[]): number => {
  if (sorted.length === 0) {
    return 0;
  }
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};
