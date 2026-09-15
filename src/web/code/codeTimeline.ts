import { byMilestoneName } from '../figures/milestones';

export interface TimelineMergeRequest {
  mergedAt?: string | null;
  milestone?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

export interface LinePoint {
  label: string;
  additions: number;
  // Positive: the chart mirrors deletions below the axis itself.
  deletions: number;
}

const linesBy = (
  mergeRequests: readonly TimelineMergeRequest[],
  labelOf: (mergeRequest: TimelineMergeRequest) => string | null | undefined,
): LinePoint[] => {
  const points = new Map<string, LinePoint>();

  for (const mergeRequest of mergeRequests) {
    const label = labelOf(mergeRequest);
    if (!label) {
      continue;
    }
    const current = points.get(label) ?? { label, additions: 0, deletions: 0 };
    points.set(label, current);
    current.additions += mergeRequest.totalLinesAdded;
    current.deletions += mergeRequest.totalLinesDeleted;
  }

  return [...points.values()];
};

export const dailyLines = (mergeRequests: readonly TimelineMergeRequest[]): LinePoint[] =>
  // UTC, so the chart does not depend on where it was built.
  linesBy(mergeRequests, (mergeRequest) =>
    mergeRequest.mergedAt ? new Date(mergeRequest.mergedAt).toISOString().split('T')[0] : null,
  ).sort((a, b) => a.label.localeCompare(b.label));

export const milestoneLines = (mergeRequests: readonly TimelineMergeRequest[]): LinePoint[] =>
  linesBy(mergeRequests, (mergeRequest) => mergeRequest.milestone).sort((a, b) => byMilestoneName(a.label, b.label));

export const withoutMilestone = (mergeRequests: readonly TimelineMergeRequest[]): number =>
  mergeRequests.filter((mergeRequest) => !mergeRequest.milestone).length;
