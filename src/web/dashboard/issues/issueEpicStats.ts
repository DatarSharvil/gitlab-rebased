import { pluralize } from '../../components/utils';
import { commentsOn, pick } from '../../figures/rankers';
import { sum, sumBy } from '../../figures/sums';
import { type Highlight, highlightOf, type Titled, type Untitled } from '../highlights';
import { byMilestoneName, type TrendView, trendSeries } from '../trendSeries';

export type Assignment = 'Assigned' | 'Authored';

type Counted = { createdAt: string; commentCount: number; state: string };

type Listed = Titled & { labels: string[] };

type CountedIssue = Counted & {
  issueTypes: Assignment[];
  weight: number | null;
  milestone: string | null;
  hasBlockingIssues: boolean;
  projectId: string;
};

export type PublicStatsIssue = CountedIssue & Listed;
export type PrivateStatsIssue = CountedIssue & Untitled;
export type StatsIssue = PublicStatsIssue | PrivateStatsIssue;

type CountedEpic = Counted & { epicTypes: Assignment[]; groupId: string };

export type PublicStatsEpic = CountedEpic & Listed;
export type PrivateStatsEpic = CountedEpic & Untitled;
export type StatsEpic = PublicStatsEpic | PrivateStatsEpic;

export type StatsItem = StatsIssue | StatsEpic;

const isIssue = <Item extends StatsItem>(item: Item): item is Item & StatsIssue => 'issueTypes' in item;

const inRole =
  (assignment: Assignment) =>
  (item: StatsItem): boolean =>
    (isIssue(item) ? item.issueTypes : item.epicTypes).includes(assignment);

const count = (items: StatsItem[], keep: (item: StatsItem) => boolean) => items.filter(keep).length;

export const itemTotals = (items: StatsItem[]) => ({
  authored: count(items, inRole('Authored')),
  assigned: count(items, inRole('Assigned')),
  closed: count(items, (item) => item.state === 'closed'),
  comments: sum(items.map((item) => item.commentCount)),
  places: new Set(items.map((item) => (isIssue(item) ? item.projectId : item.groupId))).size,
  weight: sum(items.map((item) => (isIssue(item) ? (item.weight ?? 0) : 0))),
  blocking: count(items, (item) => isIssue(item) && item.hasBlockingIssues),
});

const periodOf = (view: TrendView) => ({
  view,
  dateOf: (item: StatsItem) => item.createdAt,
  milestoneOf: (item: StatsItem) => (isIssue(item) ? item.milestone : null),
});

export const issueEpicTrend = (items: StatsItem[], view: TrendView, withAssigned: boolean) => {
  const authored = items.filter(inRole('Authored'));
  const reading = periodOf(view);
  return withAssigned
    ? trendSeries({ authored, assigned: items.filter(inRole('Assigned')) }, reading)
    : trendSeries({ authored }, reading);
};

export const openedAndClosed = (items: StatsItem[], view: TrendView) => {
  const closed = (item: StatsItem) => item.state === 'closed';
  const figure = trendSeries(
    { closed: items.filter(closed), open: items.filter((item) => !closed(item)) },
    periodOf(view),
  );
  return [...figure.data.closed, ...figure.data.open].some(Boolean) ? figure : undefined;
};

export const topLabels = (items: StatsItem[]): [string, number][] => {
  const labels = items.flatMap((item) => (item.private ? [] : item.labels));

  return [...sumBy(labels, (label) => label)].sort(([, a], [, b]) => b - a).slice(0, 5);
};

export const issueEpicHighlights = (items: StatsItem[], noun: 'issue' | 'epic'): Highlight[] => {
  const listed = items.filter((item) => !item.private);
  const hottest = pick(listed, commentsOn);
  const milestones = sumBy(listed.filter(inRole('Authored')), (item) => (isIssue(item) ? item.milestone : null));
  const busiest = pick(
    [...milestones].sort(([a], [b]) => byMilestoneName(a, b)),
    ([, issues]) => issues,
  );

  return [
    hottest && highlightOf(`Hottest ${noun}`, hottest.record, pluralize(hottest.value, 'comment')),
    busiest && {
      label: 'Busiest milestone',
      named: busiest.record[0],
      figure: `${pluralize(busiest.value, 'issue')} authored`,
    },
  ].filter((highlight) => highlight !== undefined);
};
