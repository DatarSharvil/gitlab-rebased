import { describe, expect, it } from 'vitest';
import { calculateReviewTimeStats } from './reviewTimeStats';

const hours = (...durations: number[]) => durations.map((duration) => ({ reviewDurationSeconds: duration * 3600 }));

describe('calculateReviewTimeStats', () => {
  it('reports the mean review time in hours', () => {
    expect(calculateReviewTimeStats(hours(1, 2, 6), 'average')).toBe(3);
  });

  it('reports the middle review time of an odd run', () => {
    expect(calculateReviewTimeStats(hours(6, 1, 2), 'median')).toBe(2);
  });

  it('averages the middle pair of an even run', () => {
    expect(calculateReviewTimeStats(hours(1, 2, 4, 9), 'median')).toBe(3);
  });

  // The sort behind the median runs on a copy; sorting in place would reorder the caller's records.
  it('leaves the records it was handed in the order they arrived', () => {
    const records = hours(6, 1, 2);

    calculateReviewTimeStats(records, 'median');

    expect(records.map((mr) => mr.reviewDurationSeconds)).toStrictEqual([6 * 3600, 1 * 3600, 2 * 3600]);
  });

  it('has no review time to report for a selection with no records', () => {
    expect(calculateReviewTimeStats([], 'median')).toBe(0);
    expect(calculateReviewTimeStats([], 'average')).toBe(0);
  });
});
