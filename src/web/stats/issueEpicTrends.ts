import { byMilestoneName } from '../figures/milestones';
import { sumBy } from '../figures/sums';

export type ItemMetric = 'count' | 'comments';

export type Assignment = 'Assigned' | 'Authored';

interface TrendItem {
  createdAt: string;
  commentCount: number;
}

type Assigned = { issueTypes: Assignment[] } | { epicTypes: Assignment[] };

export const inRole =
  (assignment: Assignment) =>
  (item: Assigned): boolean =>
    ('issueTypes' in item ? item.issueTypes : item.epicTypes).includes(assignment);

export const assignedTo = <Item extends Assigned>(items: Item[], assignment: Assignment): Item[] =>
  items.filter(inRole(assignment));

const weigh = (item: TrendItem, metric: ItemMetric): number => (metric === 'count' ? 1 : item.commentCount);

export const monthlyItemTotals = (items: TrendItem[], metric: ItemMetric): number[] => {
  const months = new Array(12).fill(0);

  for (const item of items) {
    months[new Date(item.createdAt).getMonth()] += weigh(item, metric);
  }

  return months;
};

export const milestoneItemTotals = (
  items: (TrendItem & { milestone?: string | null })[],
  metric: ItemMetric,
): [string, number][] =>
  [
    ...sumBy(
      items,
      (item) => item.milestone || null,
      (item) => weigh(item, metric),
    ),
  ].sort(([a], [b]) => byMilestoneName(a, b));

export const weightItemTotals = (
  items: (TrendItem & { weight?: number | null })[],
  metric: ItemMetric,
): [number, number][] =>
  [
    ...sumBy(
      items,
      (item) => item.weight,
      (item) => weigh(item, metric),
    ),
  ].sort(([a], [b]) => a - b);

export const mostCommented = <Item extends { commentCount: number }>(items: Item[]): [Item | undefined, number] =>
  items.reduce<[Item | undefined, number]>(
    (hottest, item) => (item.commentCount > hottest[1] ? [item, item.commentCount] : hottest),
    [undefined, 0],
  );
