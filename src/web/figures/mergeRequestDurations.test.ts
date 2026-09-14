import { describe, expect, it } from 'vitest';
import type { MergeRequest } from '~/cli/merge_request/merge_request_fetch';
import {
  getMergeRequestStatistics,
  mergeRequestAggregateStatisticsSchema,
} from '~/cli/merge_request/merge_request_statistics';
import { withinBound } from '~/cli/testing/connections';
import {
  mean,
  median,
  recomputedDurationsInHours,
  type StoredDuration,
  storedDurationsInHours,
} from './mergeRequestDurations';

const mr = (createdAt: string | null, mergedAt: string | null) => ({ createdAt, mergedAt });

const set = (publicMergeRequests: unknown[], privateMergeRequests: unknown[] = []) =>
  ({ publicMergeRequests, privateMergeRequests }) as never;

describe('recomputedDurationsInHours', () => {
  it('measures from opening to merge', () => {
    const durations = recomputedDurationsInHours(set([mr('2026-03-01T00:00:00Z', '2026-03-02T12:00:00Z')]));

    expect(durations).toEqual([36]);
  });

  it('includes private merge requests, so both panels quote one population', () => {
    const durations = recomputedDurationsInHours(
      set([mr('2026-03-01T00:00:00Z', '2026-03-01T02:00:00Z')], [mr('2026-03-01T00:00:00Z', '2026-03-01T04:00:00Z')]),
    );

    expect(durations).toEqual([2, 4]);
  });

  // `recordSpan` says which records have no span; this is what the list does with the answer. A
  // zero is a span, so dropping the absent ones cannot be a test of truthiness.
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

describe('storedDurationsInHours', () => {
  const hours = (...durations: (number | null)[]) =>
    durations.map((duration) => ({ mergeDurationSeconds: duration === null ? null : duration * 3600 }));

  it('reads the duration the CLI measured, in hours and ascending', () => {
    expect(storedDurationsInHours(hours(6, 1, 2))).toEqual([1, 2, 6]);
  });

  it('leaves out the record the CLI had no span to store for', () => {
    expect(storedDurationsInHours(hours(6, null, 2))).toEqual([2, 6]);
  });

  // The panel offers both, and the point of reading them off this list is that they are the
  // statistics the merge durations above are read with.
  it('is the list the panel\u2019s two figures are taken over', () => {
    expect(median(storedDurationsInHours(hours(1, 2, 4, 9)))).toBe(3);
    expect(mean(storedDurationsInHours(hours(1, 2, 6)))).toBe(3);
  });

  // The sort runs on the mapped copy; sorting in place would reorder the records a panel is listing.
  it('leaves the records it was handed in the order they arrived', () => {
    const records = hours(6, 1, 2);

    storedDurationsInHours(records);

    expect(records.map((record) => record.mergeDurationSeconds)).toStrictEqual([6 * 3600, 1 * 3600, 2 * 3600]);
  });

  it('has no duration to report for a selection with no records', () => {
    expect(storedDurationsInHours([])).toEqual([]);
  });
});

/**
 * One merge request's span is measured twice, on opposite sides of the published boundary: the CLI
 * writes `mergeDurationSeconds` and the browser recomputes it off the timestamps published beside
 * it. Nothing else compares the two, so a rule applied on one side alone would read as a working
 * page showing two figures for one record.
 */
describe('the CLI and the browser, over the same records', () => {
  // Spelled out rather than cast, so a merge request that stops carrying either timestamp fails
  // here rather than going on agreeing about a record neither side could measure.
  const fetched = (createdAt: string, mergedAt: string | null): MergeRequest => ({
    id: 'gid://gitlab/MergeRequest/1',
    iid: '1',
    title: 'A merge request',
    webUrl: 'https://gitlab.example/mr/1',
    createdAt,
    mergedAt,
    commitCount: 0,
    diffStats: [],
    project: { id: 'gid://gitlab/Project/1', name: 'a project', visibility: 'public', fullPath: 'group/project' },
    author: { username: 'someone' },
    reviewers: withinBound([]),
  });

  /**
   * What the browser would read: the CLI's statistics past the schema that decides what may be
   * written. A rule that produced a duration the schema rejects — `null` under a `z.number()`, as
   * the field was declared before this — fails here rather than at the end of a real run.
   */
  const published = (createdAt: string, mergedAt: string | null): StoredDuration =>
    mergeRequestAggregateStatisticsSchema.parse(getMergeRequestStatistics(fetched(createdAt, mergedAt)).aggregate);

  const RECORDS = [
    ['merged a day and a half after it opened', '2026-03-01T00:00:00Z', '2026-03-02T12:00:00Z'],
    ['merged in the instant it opened', '2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z'],
    ['never merged', '2026-03-01T00:00:00Z', null],
    ['merged before it was created', '2026-03-02T00:00:00Z', '2026-03-01T00:00:00Z'],
  ] as const;

  it.each(RECORDS)('agree on one %s', (_case, createdAt, mergedAt) => {
    expect(storedDurationsInHours([published(createdAt, mergedAt)])).toEqual(
      recomputedDurationsInHours(set([mr(createdAt, mergedAt)])),
    );
  });

  it('agree over a whole family, and quote the same statistics of it', () => {
    const records = RECORDS.map(([, createdAt, mergedAt]) => ({ createdAt, mergedAt }));
    const stored = storedDurationsInHours(records.map((record) => published(record.createdAt, record.mergedAt)));

    expect(stored).toEqual(recomputedDurationsInHours(set(records)));
    // Two of the four have no span, so this is a family the rule really did withhold records from.
    expect(stored).toHaveLength(2);
    expect(median(stored)).toBe(median(recomputedDurationsInHours(set(records))));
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
