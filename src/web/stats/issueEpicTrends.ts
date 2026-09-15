import { byMilestoneName } from '../figures/milestones';

export type ItemMetric = 'count' | 'comments';

export type Assignment = 'Assigned' | 'Authored';

// Both are aggregates, so a private record carries them.
export interface TrendItem {
  createdAt: string;
  commentCount: number;
}

export type Assigned = { issueTypes: Assignment[] } | { epicTypes: Assignment[] };

export const assignedTo = <Item extends Assigned>(items: Item[], assignment: Assignment): Item[] =>
  items.filter((item) => ('issueTypes' in item ? item.issueTypes : item.epicTypes).includes(assignment));

const weigh = (item: TrendItem, metric: ItemMetric): number => (metric === 'count' ? 1 : item.commentCount);

export const monthlyItemTotals = (items: TrendItem[], metric: ItemMetric): number[] => {
  const months = new Array(12).fill(0);

  for (const item of items) {
    months[new Date(item.createdAt).getMonth()] += weigh(item, metric);
  }

  return months;
};

// An epic names no milestone at all, so the epics tab draws nothing here.
export const milestoneItemTotals = (
  items: (TrendItem & { milestone?: string | null })[],
  metric: ItemMetric,
): [string, number][] => {
  const milestones = new Map<string, number>();

  for (const item of items) {
    if (item.milestone) {
      milestones.set(item.milestone, (milestones.get(item.milestone) ?? 0) + weigh(item, metric));
    }
  }

  return [...milestones.entries()].sort(([a], [b]) => byMilestoneName(a, b));
};

export const weightItemTotals = (
  items: (TrendItem & { weight?: number | null })[],
  metric: ItemMetric,
): [number, number][] => {
  const weights = new Map<number, number>();

  for (const item of items) {
    if (item.weight !== null && item.weight !== undefined) {
      weights.set(item.weight, (weights.get(item.weight) ?? 0) + weigh(item, metric));
    }
  }

  return [...weights.entries()].sort(([a], [b]) => a - b);
};

export const mostCommented = <Item extends { commentCount: number }>(items: Item[]): [Item | undefined, number] =>
  items.reduce<[Item | undefined, number]>(
    (hottest, item) => (item.commentCount > hottest[1] ? [item, item.commentCount] : hottest),
    [undefined, 0],
  );
