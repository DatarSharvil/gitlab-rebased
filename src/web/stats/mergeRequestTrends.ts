import { byMilestoneName } from '../figures/milestones';

export type TrendMetric = 'count' | 'lines';
export type TrendSort = 'merged' | 'created';

// A private record carries every field here: all of them are aggregates.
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

// A private record's milestone is one redacted placeholder, so it has no axis entry here.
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

export const largestMergeRequest = <MergeRequest extends { totalLinesAdded: number; totalLinesDeleted: number }>(
  mergeRequests: MergeRequest[],
): MergeRequest | null =>
  mergeRequests.reduce<MergeRequest | null>((largest, mergeRequest) => {
    const lines = mergeRequest.totalLinesAdded + mergeRequest.totalLinesDeleted;
    return lines > (largest ? largest.totalLinesAdded + largest.totalLinesDeleted : 0) ? mergeRequest : largest;
  }, null);
