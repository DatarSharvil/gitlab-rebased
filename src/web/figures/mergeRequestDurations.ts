import { spanSeconds } from '~/shared/recordSpan';
import { type MergeRequestBuckets, population } from '../projections/population';

const SECONDS_PER_HOUR = 3600;

const inHours = (spans: (number | null)[]): number[] =>
  spans.flatMap((seconds) => (seconds === null ? [] : [seconds / SECONDS_PER_HOUR])).sort((a, b) => a - b);

export type MergeRequestDurationSource = MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;

/** Hours from opening to merging, sorted, of the merged records among these. */
export const durationsInHours = (records: { createdAt: string; mergedAt?: string | null }[]): number[] =>
  inHours(records.map((mr) => spanSeconds(mr.createdAt, mr.mergedAt)));

export const recomputedDurationsInHours = (mergeRequests: MergeRequestDurationSource): number[] =>
  durationsInHours(population(mergeRequests));

export const mean = (sorted: number[]): number =>
  sorted.length === 0 ? 0 : sorted.reduce((total, value) => total + value, 0) / sorted.length;

export const median = (sorted: number[]): number => {
  if (sorted.length === 0) {
    return 0;
  }
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};

const SECONDS_PER_DAY = 86_400;

export const longestOpen = <Record extends { createdAt: string; mergedAt?: string | null }>(records: Record[]) =>
  records.reduce<{ days: number; record: Record } | null>((longest, record) => {
    const seconds = spanSeconds(record.createdAt, record.mergedAt);
    const days = seconds === null ? null : seconds / SECONDS_PER_DAY;
    return days !== null && (longest === null || days > longest.days) ? { days, record } : longest;
  }, null);
