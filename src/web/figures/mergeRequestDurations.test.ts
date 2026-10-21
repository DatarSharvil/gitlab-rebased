import { describe, expect, it } from 'vitest';
import { mean, median, recomputedDurationsInHours } from './mergeRequestDurations';

const mr = (createdAt: string | null, mergedAt: string | null) => ({ createdAt, mergedAt });

const set = (publicMergeRequests: unknown[], privateMergeRequests: unknown[] = []) =>
  ({ publicMergeRequests, privateMergeRequests }) as never;

describe('recomputedDurationsInHours', () => {
  it('includes private merge requests, so both panels quote one population', () => {
    const durations = recomputedDurationsInHours(
      set([mr('2026-03-01T00:00:00Z', '2026-03-01T02:00:00Z')], [mr('2026-03-01T00:00:00Z', '2026-03-01T04:00:00Z')]),
    );

    expect(durations).toEqual([2, 4]);
  });

  it('leaves out the records with no span and keeps the one whose span is zero', () => {
    const durations = recomputedDurationsInHours(
      set([
        mr('2026-03-01T00:00:00Z', null),
        mr('2026-03-02T00:00:00Z', '2026-03-01T00:00:00Z'),
        mr('2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z'),
      ]),
    );

    expect(durations).toEqual([0]);
  });

  it('returns durations in ascending order', () => {
    const durations = recomputedDurationsInHours(
      set([
        mr('2026-03-01T00:00:00Z', '2026-03-04T00:00:00Z'),
        mr('2026-03-01T00:00:00Z', '2026-03-02T00:00:00Z'),
        mr('2026-03-01T00:00:00Z', '2026-03-03T00:00:00Z'),
      ]),
    );

    expect(durations).toEqual([24, 48, 72]);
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

  it('is zero for no data', () => {
    expect(mean([])).toBe(0);
  });
});
