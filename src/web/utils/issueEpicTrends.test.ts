import { describe, expect, it } from 'vitest';
import { assignedTo, milestoneItemTotals, monthlyItemTotals, mostCommented, weightItemTotals } from './issueEpicTrends';

const issue = (
  over: { createdAt?: string; comments?: number; milestone?: string | null; weight?: number | null } = {},
) => ({
  // prettier-ignore
  issueTypes: ['Authored' as const],
  createdAt: over.createdAt ?? '2024-03-15T00:00:00Z',
  commentCount: over.comments ?? 0,
  milestone: over.milestone ?? null,
  weight: over.weight ?? null,
});

describe('assignedTo', () => {
  it('keeps the issues the reader had that role on', () => {
    const records = [issue(), { ...issue(), issueTypes: ['Assigned' as const] }];

    expect(assignedTo(records, 'Authored')).toHaveLength(1);
    expect(assignedTo(records, 'Assigned')).toHaveLength(1);
  });

  it('keeps a record that names both roles under either', () => {
    const both = [{ ...issue(), issueTypes: ['Assigned' as const, 'Authored' as const] }];

    expect(assignedTo(both, 'Authored')).toHaveLength(1);
    expect(assignedTo(both, 'Assigned')).toHaveLength(1);
  });

  // An epic names the same roles under a different key, and the chart draws both families.
  it('reads an epic role off `epicTypes`', () => {
    const epics = [{ epicTypes: ['Assigned' as const], createdAt: '2024-01-01T00:00:00Z', commentCount: 0 }];

    expect(assignedTo(epics, 'Assigned')).toHaveLength(1);
    expect(assignedTo(epics, 'Authored')).toHaveLength(0);
  });
});

describe('monthlyItemTotals', () => {
  it('gives every month of the year an entry, in order', () => {
    expect(monthlyItemTotals([], 'count')).toHaveLength(12);
  });

  it('counts an item in the month it was opened in', () => {
    expect(monthlyItemTotals([issue()], 'count')[2]).toBe(1);
  });

  it('sums the comments rather than the items when asked for comments', () => {
    expect(monthlyItemTotals([issue({ comments: 4 }), issue({ comments: 3 })], 'comments')[2]).toBe(7);
  });
});

describe('milestoneItemTotals', () => {
  it('adds up the items under each milestone that has any', () => {
    expect(milestoneItemTotals([issue({ milestone: '17.0' }), issue({ milestone: '17.0' })], 'count')).toStrictEqual([['17.0', 2]]); // prettier-ignore
  });

  it('leaves out an item with no milestone, and an epic, which declares none at all', () => {
    expect(milestoneItemTotals([issue()], 'count')).toStrictEqual([]);
    expect(milestoneItemTotals([{ createdAt: '2024-01-01T00:00:00Z', commentCount: 1 }], 'count')).toStrictEqual([]);
  });

  // The order itself is `byMilestoneName`'s; this pins that the axis goes through it.
  it('orders the axis the way milestones are ordered', () => {
    expect(milestoneItemTotals([issue({ milestone: '10' }), issue({ milestone: '9' })], 'count').map(([name]) => name)).toStrictEqual(['9', '10']); // prettier-ignore
  });
});

describe('weightItemTotals', () => {
  it('adds up the items at each weight, lightest first', () => {
    const records = [issue({ weight: 5 }), issue({ weight: 1 }), issue({ weight: 5 })];

    expect(weightItemTotals(records, 'count')).toStrictEqual([
      [1, 1],
      [5, 2],
    ]);
  });

  // Zero is a weight the reader set; absent is not.
  it('keeps a weight of zero and leaves an unweighted item out', () => {
    expect(weightItemTotals([issue({ weight: 0 }), issue()], 'count')).toStrictEqual([[0, 1]]);
  });
});

describe('mostCommented', () => {
  it('names the item that drew the most comments', () => {
    expect(mostCommented([issue({ comments: 2 }), issue({ comments: 9 })])[1]).toBe(9);
  });

  it('has none to name for a run with no items', () => {
    expect(mostCommented([])).toStrictEqual([undefined, 0]);
  });
});
