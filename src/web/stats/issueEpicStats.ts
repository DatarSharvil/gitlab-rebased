import { monthNameOf, monthsInOrder } from './months';

type Counted = {
  createdAt: string;
  commentCount: number;
  state: string;
};

export type Assignment = 'Assigned' | 'Authored';

type Listed = {
  labels: string[];
  id: string;
  title: string;
  webUrl: string;
  commentCounts: { numberOfComments: number }[];
};

// Declared rather than optional: a projection that stopped sending one should fail the page, not fold nothing.
type CountedIssue = Counted & {
  issueTypes: Assignment[];
  weight: number | null;
  // Folded off both arms: a private issue's is the redacted placeholder, which the filter offers too.
  milestone: string | null;
  hasBlockingIssues: boolean;
  projectId: string;
};

export type PublicStatsIssue = CountedIssue & Listed & { private: false; projectFullPath: string; authorUsername: string }; // prettier-ignore
export type PrivateStatsIssue = CountedIssue & { private: true };
export type StatsIssue = PublicStatsIssue | PrivateStatsIssue;

type CountedEpic = Counted & { epicTypes: Assignment[]; groupId: string };

export type PublicStatsEpic = CountedEpic & Listed & { private: false; groupFullPath: string };
export type PrivateStatsEpic = CountedEpic & { private: true };
export type StatsEpic = PublicStatsEpic | PrivateStatsEpic;

export type StatsItem = StatsIssue | StatsEpic;
export type ListedStatsItem = PublicStatsIssue | PublicStatsEpic;

export type FilterType = 'month' | 'milestone' | 'weight';

export const isIssue = <Item extends StatsItem>(item: Item): item is Item & StatsIssue => 'issueTypes' in item;

// Private records fill these lists too: a month, a weight and a redacted milestone are aggregates.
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

// A count and no name: the private half is summarised rather than listed.
export const privateSummary = (items: StatsItem[]) => ({
  count: items.filter((item) => item.private).length,
});
