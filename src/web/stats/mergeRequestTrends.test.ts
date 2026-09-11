import { describe, expect, it } from 'vitest';
import { largestMergeRequest, milestoneTotals, monthlyTotals } from './mergeRequestTrends';

const mr = (
  over: { createdAt?: string; mergedAt?: string | null; lines?: number; milestone?: string | null } = {},
) => ({
  createdAt: over.createdAt ?? '2024-01-15T00:00:00Z',
  mergedAt: over.mergedAt === undefined ? '2024-03-15T00:00:00Z' : over.mergedAt,
  totalLinesAdded: over.lines ?? 0,
  totalLinesDeleted: 0,
  milestone: over.milestone ?? null,
});

describe('monthlyTotals', () => {
  it('gives every month of the year an entry, in order', () => {
    expect(monthlyTotals([], 'count', 'merged')).toHaveLength(12);
  });

  it('counts a merge request in the month of the date the reader sorted by', () => {
    expect(monthlyTotals([mr()], 'count', 'merged')[2]).toBe(1);
    expect(monthlyTotals([mr()], 'count', 'created')[0]).toBe(1);
  });

  it('sums the lines changed rather than the records when asked for lines', () => {
    expect(monthlyTotals([mr({ lines: 40 }), mr({ lines: 2 })], 'lines', 'merged')[2]).toBe(42);
  });

  // A merge request still open has no merge date to plot against, but it has a creation date.
  it('leaves an unmerged record out of the merged view and keeps it in the created one', () => {
    expect(monthlyTotals([mr({ mergedAt: null })], 'count', 'merged').every((month) => month === 0)).toBe(true);
    expect(monthlyTotals([mr({ mergedAt: null })], 'count', 'created')[0]).toBe(1);
  });
});

describe('milestoneTotals', () => {
  it('adds up the records under each milestone that has any', () => {
    expect(milestoneTotals([mr({ milestone: '17.0' }), mr({ milestone: '17.0' })], 'count', 'merged')).toStrictEqual([['17.0', 2]]); // prettier-ignore
  });

  it('leaves out a record with no milestone rather than giving it an axis entry', () => {
    expect(milestoneTotals([mr()], 'count', 'merged')).toStrictEqual([]);
  });

  // The order itself is `byMilestoneName`'s; this pins that the axis goes through it.
  it('orders the axis the way milestones are ordered', () => {
    const records = [mr({ milestone: '10' }), mr({ milestone: '9' })];

    expect(milestoneTotals(records, 'count', 'merged').map(([name]) => name)).toStrictEqual(['9', '10']);
  });

  it('leaves an unmerged record out of the merged view and keeps it in the created one', () => {
    const open = [mr({ mergedAt: null, milestone: '17.0' })];

    expect(milestoneTotals(open, 'count', 'merged')).toStrictEqual([]);
    expect(milestoneTotals(open, 'count', 'created')).toStrictEqual([['17.0', 1]]);
  });
});

describe('largestMergeRequest', () => {
  it('picks the record with the most lines added and deleted between them', () => {
    expect(largestMergeRequest([mr({ lines: 3 }), mr({ lines: 9 }), mr({ lines: 5 })])?.totalLinesAdded).toBe(9);
  });

  it('has none to name when there are no records', () => {
    expect(largestMergeRequest([])).toBeNull();
  });
});
