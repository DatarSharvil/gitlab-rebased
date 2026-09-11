import { byMilestoneName } from '../figures/milestones';

/**
 * The code impact timeline's two series, lifted out of the island so a test can reach them: no
 * island is mounted by any suite, so a narrowing that dropped a field a series reads would be
 * caught by nothing otherwise.
 */

/**
 * What a point on either series is weighed by, and the two things a point can be bucketed under.
 * Stated as what this reads rather than as the published schema, so a whole merge request
 * satisfies it and a projection down to these four does too.
 */
export interface TimelineMergeRequest {
  mergedAt?: string | null;
  milestone?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

/**
 * One point on each of the two series: the day or the milestone it stands for, and the lines it
 * is credited with. Both counts are positive; the chart mirrors deletions below the axis itself.
 */
export interface LinePoint {
  label: string;
  additions: number;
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

/**
 * One point per day anything merged, earliest first. The day is read in UTC, so the chart does not
 * depend on where it was built, and a merge request still open lands on no day at all.
 */
export const dailyLines = (mergeRequests: readonly TimelineMergeRequest[]): LinePoint[] =>
  linesBy(mergeRequests, (mergeRequest) =>
    mergeRequest.mergedAt ? new Date(mergeRequest.mergedAt).toISOString().split('T')[0] : null,
  ).sort((a, b) => a.label.localeCompare(b.label));

/**
 * One point per milestone that has anything on it, numbered milestones in numeric order and the
 * rest alphabetically. A merge request on no milestone is left out and counted below instead.
 */
export const milestoneLines = (mergeRequests: readonly TimelineMergeRequest[]): LinePoint[] =>
  linesBy(mergeRequests, (mergeRequest) => mergeRequest.milestone).sort((a, b) => byMilestoneName(a.label, b.label));

/** How many of these the milestone view leaves out, which is what the note under it reports. */
export const withoutMilestone = (mergeRequests: readonly TimelineMergeRequest[]): number =>
  mergeRequests.filter((mergeRequest) => !mergeRequest.milestone).length;
