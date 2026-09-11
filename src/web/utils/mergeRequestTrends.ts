import { byMilestoneName } from '../figures/milestones';

/**
 * The merge request trend chart's series, lifted out of the island so a test can reach them: no
 * island is mounted by any suite, so a narrowing that dropped a field a series reads would be
 * caught by nothing otherwise.
 */

/** Whether a series counts merge requests or the lines they changed. */
export type TrendMetric = 'count' | 'lines';
/** Which of a merge request's two dates it is plotted against. */
export type TrendSort = 'merged' | 'created';

/** What a point on either series is weighed by. A private record carries all of it. */
export interface TrendMergeRequest {
  createdAt: string;
  mergedAt?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

const weigh = (mergeRequest: TrendMergeRequest, metric: TrendMetric): number =>
  metric === 'count' ? 1 : mergeRequest.totalLinesAdded + mergeRequest.totalLinesDeleted;

/** One entry per month of the year, in order, whether or not anything landed in it. */
export const monthlyTotals = (mergeRequests: TrendMergeRequest[], metric: TrendMetric, sortBy: TrendSort): number[] => {
  const months = new Array(12).fill(0);

  for (const mergeRequest of mergeRequests) {
    const date = sortBy === 'merged' ? mergeRequest.mergedAt : mergeRequest.createdAt;
    if (!date) {
      continue;
    }
    months[new Date(date).getMonth()] += weigh(mergeRequest, metric);
  }

  return months;
};

/**
 * One entry per milestone that has anything in it, numbered milestones in numeric order and the
 * rest alphabetically. A private record's milestone is one redacted placeholder, so it names no
 * milestone this chart has an axis entry for and only the itemised bucket reaches here.
 */
export const milestoneTotals = (
  mergeRequests: (TrendMergeRequest & { milestone?: string | null })[],
  metric: TrendMetric,
  sortBy: TrendSort,
): [string, number][] => {
  const milestones = new Map<string, number>();

  for (const mergeRequest of mergeRequests) {
    if (sortBy === 'merged' && !mergeRequest.mergedAt) {
      continue;
    }
    if (mergeRequest.milestone) {
      milestones.set(mergeRequest.milestone, (milestones.get(mergeRequest.milestone) ?? 0) + weigh(mergeRequest, metric)); // prettier-ignore
    }
  }

  return [...milestones.entries()].sort(([a], [b]) => byMilestoneName(a, b));
};

/** The merge request the prose under the chart calls the reader's largest, or none if there are none. */
export const largestMergeRequest = <MergeRequest extends { totalLinesAdded: number; totalLinesDeleted: number }>(
  mergeRequests: MergeRequest[],
): MergeRequest | null =>
  mergeRequests.reduce<MergeRequest | null>((largest, mergeRequest) => {
    const lines = mergeRequest.totalLinesAdded + mergeRequest.totalLinesDeleted;
    return lines > (largest ? largest.totalLinesAdded + largest.totalLinesDeleted : 0) ? mergeRequest : largest;
  }, null);
