import { describe, expect, it } from 'vitest';
import { dailyLines, milestoneLines, type TimelineMergeRequest, withoutMilestone } from './codeTimeline';

const merged = (over: Partial<TimelineMergeRequest> = {}): TimelineMergeRequest => ({
  mergedAt: '2026-03-04T09:00:00Z',
  milestone: '17.0',
  totalLinesAdded: 1,
  totalLinesDeleted: 1,
  ...over,
});

describe('dailyLines', () => {
  it('credits every merge request to the day it merged, earliest day first', () => {
    const points = dailyLines([
      merged({ mergedAt: '2026-03-04T09:00:00Z', totalLinesAdded: 10, totalLinesDeleted: 2 }),
      merged({ mergedAt: '2026-01-09T23:00:00Z', totalLinesAdded: 4, totalLinesDeleted: 1 }),
      merged({ mergedAt: '2026-03-04T22:30:00Z', totalLinesAdded: 5, totalLinesDeleted: 3 }),
    ]);

    expect(points).toEqual([
      { label: '2026-01-09', additions: 4, deletions: 1 },
      { label: '2026-03-04', additions: 15, deletions: 5 },
    ]);
  });

  // The day is read in UTC, so a run in Auckland and a run in Denver draw the same chart.
  it('reads the day in UTC, whatever the reader is in', () => {
    expect(dailyLines([merged({ mergedAt: '2026-12-31T23:30:00Z' })])[0].label).toBe('2026-12-31');
  });

  it('plots no point for a merge request that never merged', () => {
    expect(dailyLines([merged({ mergedAt: null }), merged({ mergedAt: undefined })])).toEqual([]);
  });

  it('reports both counts positive, so the chart owns which of them it mirrors', () => {
    expect(dailyLines([merged({ totalLinesDeleted: 7 })])[0].deletions).toBe(7);
  });
});

describe('milestoneLines', () => {
  it('credits every merge request to its milestone, numbered milestones in numeric order', () => {
    const points = milestoneLines([
      merged({ milestone: '17.2', totalLinesAdded: 1, totalLinesDeleted: 0 }),
      merged({ milestone: '9.0', totalLinesAdded: 2, totalLinesDeleted: 0 }),
      merged({ milestone: '17.2', totalLinesAdded: 3, totalLinesDeleted: 4 }),
    ]);

    expect(points).toEqual([
      { label: '9.0', additions: 2, deletions: 0 },
      { label: '17.2', additions: 4, deletions: 4 },
    ]);
  });

  it('plots no point for a merge request on no milestone', () => {
    expect(milestoneLines([merged({ milestone: null }), merged({ milestone: '' })])).toEqual([]);
  });

  // The milestone view is the one the merge date does not decide, so an open merge request on a
  // milestone still carries its lines.
  it('plots a merge request that never merged, which its milestone still names', () => {
    expect(milestoneLines([merged({ mergedAt: null, milestone: '17.0' })])).toHaveLength(1);
  });
});

describe('withoutMilestone', () => {
  it('counts what the milestone view leaves out', () => {
    expect(withoutMilestone([merged(), merged({ milestone: null }), merged({ milestone: '' })])).toBe(2);
  });

  it('counts none over an empty population', () => {
    expect(withoutMilestone([])).toBe(0);
  });
});
