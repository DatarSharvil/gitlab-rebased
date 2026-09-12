import { spanSeconds } from '~/shared/recordSpan';
import { type MergeRequestBuckets, population } from '../projections/population';

const SECONDS_PER_HOUR = 3600;

/**
 * The hours `mean` and `median` are taken over: a record `recordSpan` gives no span for is absent
 * rather than counted as zero, and the list is ascending, which is the order they read. Built off
 * a mapped copy rather than sorted in place, so the records a panel is listing keep the order it
 * listed them in.
 */
const inHours = (spans: (number | null)[]): number[] =>
  spans.flatMap((seconds) => (seconds === null ? [] : [seconds / SECONDS_PER_HOUR])).sort((a, b) => a - b);

/** The two timestamps a duration is the difference of, which is every field this reads. */
export type MergeRequestDurationSource = MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;

/** The span recomputed in the browser, off the timestamps the CLI measured its own from. */
export const recomputedDurationsInHours = (mergeRequests: MergeRequestDurationSource): number[] =>
  inHours(population(mergeRequests).map((mr) => spanSeconds(mr.createdAt, mr.mergedAt)));

/** The one field a stored duration is read off. A private record carries it: a duration is an aggregate. */
export interface StoredDuration {
  mergeDurationSeconds: number | null;
}

/** The same span, read off the record the CLI wrote it into rather than measured a second time. */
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
