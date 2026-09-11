import { byMilestoneName } from '../figures/milestones';

/**
 * The issue and epic trend chart's series, lifted out of the island so a test can reach them: no
 * island is mounted by any suite, so a narrowing that dropped a field a series reads would be
 * caught by nothing otherwise.
 */

/** Whether a series counts items or the comments on them. */
export type ItemMetric = 'count' | 'comments';

/** The role the reader had on an item, which the two series are split by. */
export type Assignment = 'Assigned' | 'Authored';

/** What every series here weighs an item by. Both are aggregates, so a private record carries them. */
export interface TrendItem {
  createdAt: string;
  commentCount: number;
}

/** An issue names the reader's roles under `issueTypes`, an epic under `epicTypes`. */
export type Assigned = { issueTypes: Assignment[] } | { epicTypes: Assignment[] };

export const assignedTo = <Item extends Assigned>(items: Item[], assignment: Assignment): Item[] =>
  items.filter((item) => ('issueTypes' in item ? item.issueTypes : item.epicTypes).includes(assignment));

const weigh = (item: TrendItem, metric: ItemMetric): number => (metric === 'count' ? 1 : item.commentCount);

/** One entry per month of the year, in order, whether or not anything was opened in it. */
export const monthlyItemTotals = (items: TrendItem[], metric: ItemMetric): number[] => {
  const months = new Array(12).fill(0);

  for (const item of items) {
    months[new Date(item.createdAt).getMonth()] += weigh(item, metric);
  }

  return months;
};

/**
 * One entry per milestone that has anything in it, numbered milestones in numeric order and the
 * rest alphabetically. An epic names no milestone at all, so the epics tab draws nothing here.
 */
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

/** One entry per weight that was used, lightest first. An unweighted item has no entry. */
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

/** The item the prose under the chart calls the reader's hottest, and how many comments it drew. */
export const mostCommented = <Item extends { commentCount: number }>(items: Item[]): [Item | undefined, number] =>
  items.reduce<[Item | undefined, number]>(
    (hottest, item) => (item.commentCount > hottest[1] ? [item, item.commentCount] : hottest),
    [undefined, 0],
  );
