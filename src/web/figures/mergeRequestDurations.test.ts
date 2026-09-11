import { describe, expect, it } from 'vitest';
import { mean, median, mergeRequestDurationsInHours, reviewDurationsInHours } from './mergeRequestDurations';

const mr = (createdAt: string | null, mergedAt: string | null) => ({ createdAt, mergedAt });

const set = (publicMergeRequests: unknown[], privateMergeRequests: unknown[] = []) =>
  ({ publicMergeRequests, privateMergeRequests }) as never;

describe('mergeRequestDurationsInHours', () => {
  it('measures from opening to merge', () => {
    const durations = mergeRequestDurationsInHours(set([mr('2026-03-01T00:00:00Z', '2026-03-02T12:00:00Z')]));

    expect(durations).toEqual([36]);
  });

  it('includes private merge requests, so both panels quote one population', () => {
    const durations = mergeRequestDurationsInHours(
      set([mr('2026-03-01T00:00:00Z', '2026-03-01T02:00:00Z')], [mr('2026-03-01T00:00:00Z', '2026-03-01T04:00:00Z')]),
    );

    expect(durations).toEqual([2, 4]);
  });

  it('keeps merge requests that took longer than a month', () => {
    const durations = mergeRequestDurationsInHours(set([mr('2026-01-01T00:00:00Z', '2026-04-01T00:00:00Z')]));

    expect(durations).toHaveLength(1);
    expect(durations[0]).toBeGreaterThan(720);
  });

  it('omits a merge request that has not merged rather than counting it as zero', () => {
    const durations = mergeRequestDurationsInHours(set([mr('2026-03-01T00:00:00Z', null)]));

    expect(durations).toEqual([]);
  });

  it('keeps a merge request merged in the same instant it was opened', () => {
    const durations = mergeRequestDurationsInHours(set([mr('2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z')]));

    expect(durations).toEqual([0]);
  });

  it('omits a merge recorded before the opening it belongs to', () => {
    const durations = mergeRequestDurationsInHours(set([mr('2026-03-02T00:00:00Z', '2026-03-01T00:00:00Z')]));

    expect(durations).toEqual([]);
  });

  it('returns durations in ascending order', () => {
    const durations = mergeRequestDurationsInHours(
      set([
        mr('2026-03-01T00:00:00Z', '2026-03-04T00:00:00Z'),
        mr('2026-03-01T00:00:00Z', '2026-03-02T00:00:00Z'),
        mr('2026-03-01T00:00:00Z', '2026-03-03T00:00:00Z'),
      ]),
    );

    expect(durations).toEqual([24, 48, 72]);
  });
});

describe('reviewDurationsInHours', () => {
  const hours = (...durations: number[]) => durations.map((duration) => ({ reviewDurationSeconds: duration * 3600 }));

  it('reads the duration the CLI measured, in hours and ascending', () => {
    expect(reviewDurationsInHours(hours(6, 1, 2))).toEqual([1, 2, 6]);
  });

  // The panel offers both, and the point of reading them off this list is that they are the
  // statistics the merge durations above are read with.
  it('is the list the panel\u2019s two figures are taken over', () => {
    expect(median(reviewDurationsInHours(hours(1, 2, 4, 9)))).toBe(3);
    expect(mean(reviewDurationsInHours(hours(1, 2, 6)))).toBe(3);
  });

  // The sort runs on the mapped copy; sorting in place would reorder the records a panel is listing.
  it('leaves the records it was handed in the order they arrived', () => {
    const records = hours(6, 1, 2);

    reviewDurationsInHours(records);

    expect(records.map((mr) => mr.reviewDurationSeconds)).toStrictEqual([6 * 3600, 1 * 3600, 2 * 3600]);
  });

  it('has no duration to report for a selection with no records', () => {
    expect(reviewDurationsInHours([])).toEqual([]);
  });
});

describe('median', () => {
  it('takes the middle value of an odd count', () => {
    expect(median([1, 2, 30])).toBe(2);
  });

  it('interpolates an even count, so two panels agree on the figure', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it('is zero for no data', () => {
    expect(median([])).toBe(0);
  });
});

describe('mean', () => {
  it('averages', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });

  it('is not dragged by outliers the way a median is not', () => {
    expect(mean([1, 2, 3, 1000])).toBeGreaterThan(median([1, 2, 3, 1000]));
  });

  it('is zero for no data', () => {
    expect(mean([])).toBe(0);
  });
});
