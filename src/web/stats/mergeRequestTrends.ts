import { byMilestoneName } from '../figures/milestones';
import { sumBy } from '../figures/sums';

export type TrendMetric = 'count' | 'lines';
export type TrendSort = 'merged' | 'created';

export interface TrendMergeRequest {
  createdAt: string;
  mergedAt?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

const weigh = (mergeRequest: TrendMergeRequest, metric: TrendMetric): number =>
  metric === 'count' ? 1 : mergeRequest.totalLinesAdded + mergeRequest.totalLinesDeleted;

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

export const milestoneTotals = (
  mergeRequests: (TrendMergeRequest & { milestone?: string | null })[],
  metric: TrendMetric,
  sortBy: TrendSort,
): [string, number][] =>
  [
    ...sumBy(
      mergeRequests.filter((mergeRequest) => sortBy !== 'merged' || mergeRequest.mergedAt),
      (mergeRequest) => mergeRequest.milestone || null,
      (mergeRequest) => weigh(mergeRequest, metric),
    ),
  ].sort(([a], [b]) => byMilestoneName(a, b));

export const largestMergeRequest = <MergeRequest extends { totalLinesAdded: number; totalLinesDeleted: number }>(
  mergeRequests: MergeRequest[],
): MergeRequest | null =>
  mergeRequests.reduce<MergeRequest | null>((largest, mergeRequest) => {
    const lines = mergeRequest.totalLinesAdded + mergeRequest.totalLinesDeleted;
    return lines > (largest ? largest.totalLinesAdded + largest.totalLinesDeleted : 0) ? mergeRequest : largest;
  }, null);
