import { monthNameOf, monthsInOrder } from './months';

/**
 * The issue and epic panel's figures, lifted out of the island so a test can reach them: no island
 * is mounted by any suite, so a narrowing that dropped a field a figure reads would be caught by
 * nothing otherwise.
 *
 * Every operation here takes the two record families as one list, because the panel's tabs decide
 * which family reaches it and none of the figures below asks again. An epic carries no weight, no
 * milestone and no project, so it contributes nothing to the three figures folded off those.
 */

/** What every figure here folds off either family, whichever bucket the record came from. */
type Counted = {
  createdAt: string;
  commentCount: number;
  state: string;
};

/** The roles the reader had on a record, which the panel's second pair of tabs narrows by. */
export type Assignment = 'Assigned' | 'Authored';

/** What the listing renders of a record it may name. An epic declares no author, so this omits one. */
type Listed = {
  labels: string[];
  id: string;
  title: string;
  webUrl: string;
  commentCounts: { numberOfComments: number }[];
};

// The weight and the milestone are declared rather than optional, though an issue may carry
// neither: both reach the panel on both arms, and a projection that stopped sending one should
// fail the page rather than quietly fold a figure off nothing.
type CountedIssue = Counted & {
  issueTypes: Assignment[];
  weight: number | null;
  milestone: string | null;
  hasBlockingIssues: boolean;
  projectId: string;
};

// The milestone is folded off both arms, unlike a merge request's: a private issue's is the
// redacted placeholder, which the filter has always offered over the whole population.
export type PublicStatsIssue = CountedIssue & Listed & { private: false; projectFullPath: string; authorUsername: string }; // prettier-ignore
export type PrivateStatsIssue = CountedIssue & { private: true };
export type StatsIssue = PublicStatsIssue | PrivateStatsIssue;

type CountedEpic = Counted & { epicTypes: Assignment[]; groupId: string };

export type PublicStatsEpic = CountedEpic & Listed & { private: false; groupFullPath: string };
export type PrivateStatsEpic = CountedEpic & { private: true };
export type StatsEpic = PublicStatsEpic | PrivateStatsEpic;

export type StatsItem = StatsIssue | StatsEpic;
/** A record the listing may name, which is either family's public arm. */
export type ListedStatsItem = PublicStatsIssue | PublicStatsEpic;

/** Which of the three lists the reader is filtering by. The last two are offered over issues alone. */
export type FilterType = 'month' | 'milestone' | 'weight';

/** An issue names its roles under `issueTypes`, an epic under `epicTypes`. */
export const isIssue = <Item extends StatsItem>(item: Item): item is Item & StatsIssue => 'issueTypes' in item;

/**
 * The options the filter offers, over whichever records it is handed. Every field read here is
 * folded off both arms, so a private record puts a month, a weight and its redacted milestone in
 * the lists alongside the public ones.
 *
 * Weight and milestone come from the issues among those records and nothing else, which is what
 * `matchingFilter` then keeps: an epic carries neither. The panel hands over one family at a time,
 * so on the epics tab the two lists are empty rather than the months, which no epic would match.
 */
export const filterOptions = (items: StatsItem[], filterType: FilterType): string[] => {
  if (filterType === 'weight') {
    const weights = items.flatMap((item) => (isIssue(item) && item.weight != null ? [item.weight] : []));
    return [...new Set(weights)].sort((a, b) => a - b).map(String);
  }

  if (filterType === 'milestone') {
    return [...new Set(items.flatMap((item) => (isIssue(item) && item.milestone ? [item.milestone] : [])))].sort();
  }

  return monthsInOrder(items.map((item) => item.createdAt));
};

/** The records the reader's filter leaves, or all of them when nothing is selected. */
export const matchingFilter = <Item extends StatsItem>(
  items: Item[],
  filterType: FilterType,
  selected: string,
): Item[] => {
  if (!selected) {
    return items;
  }

  return items.filter((item) => {
    if (filterType === 'weight') {
      return isIssue(item) && item.weight === Number.parseInt(selected, 10);
    }
    if (filterType === 'milestone') {
      return isIssue(item) && item.milestone === selected;
    }
    return monthNameOf(item.createdAt) === selected;
  });
};

/** The six figures across the panel, over whichever records the filter left. */
export const itemTotals = (items: StatsItem[]) => ({
  totalItems: items.length,
  totalComments: items.reduce((total, item) => total + item.commentCount, 0),
  totalWeight: items.reduce((total, item) => total + (isIssue(item) ? (item.weight ?? 0) : 0), 0),
  stateCount: items.reduce<Record<string, number>>((states, item) => {
    states[item.state] = (states[item.state] ?? 0) + 1;
    return states;
  }, {}),
  blockingIssuesCount: items.filter((item) => isIssue(item) && item.hasBlockingIssues).length,
  projectCount: new Set(items.map((item) => (isIssue(item) ? item.projectId : item.groupId))).size,
});

/** How many records wear each of the five busiest labels, busiest first. */
export const topLabels = (items: StatsItem[]): [string, number][] => {
  const tally = new Map<string, number>();

  for (const item of items) {
    // A label is content, so the projection keeps it off the private arm and there is none to read.
    if (item.private) {
      continue;
    }
    for (const label of item.labels) {
      tally.set(label, (tally.get(label) ?? 0) + 1);
    }
  }

  return [...tally.entries()].sort(([, a], [, b]) => b - a).slice(0, 5);
};

/**
 * The public records grouped under the path they hang from — an issue's project, an epic's group —
 * busiest first, and newest first within each.
 */
export const byPath = (items: StatsItem[]): Map<string, ListedStatsItem[]> => {
  const paths = new Map<string, ListedStatsItem[]>();

  for (const item of items) {
    if (item.private) {
      continue;
    }
    const path = isIssue(item) ? item.projectFullPath : item.groupFullPath;
    const existing = paths.get(path);
    if (existing) {
      existing.push(item);
    } else {
      paths.set(path, [item]);
    }
  }

  for (const grouped of paths.values()) {
    grouped.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  return new Map([...paths.entries()].sort(([, a], [, b]) => b.length - a.length));
};

/** What the panel says about the private half instead of listing it: a count and no name. */
export const privateSummary = (items: StatsItem[]) => ({
  count: items.filter((item) => item.private).length,
});
