import { spanSeconds } from '~/shared/recordSpan';
import { type MergeRequestBuckets, population } from '../projections/population';

const SECONDS_PER_HOUR = 3600;

const inHours = (spans: (number | null)[]): number[] =>
  // `flatMap` makes the copy this sorts; sorting in place would reorder the records a panel is listing.
  spans.flatMap((seconds) => (seconds === null ? [] : [seconds / SECONDS_PER_HOUR])).sort((a, b) => a - b);

export type MergeRequestDurationSource = MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;

export const recomputedDurationsInHours = (mergeRequests: MergeRequestDurationSource): number[] =>
  inHours(population(mergeRequests).map((mr) => spanSeconds(mr.createdAt, mr.mergedAt)));

export interface StoredDuration {
  // A private record carries this: a duration is an aggregate rather than content.
  mergeDurationSeconds: number | null;
}

export const storedDurationsInHours = (mergeRequests: StoredDuration[]): number[] =>
  inHours(mergeRequests.map((mr) => mr.mergeDurationSeconds));

export const mean = (sorted: number[]): number =>
  sorted.length === 0 ? 0 : sorted.reduce((total, value) => total + value, 0) / sorted.length;

export const median = (sorted: number[]): number => {
  if (sorted.length === 0) {
    return 0;
  }
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};
