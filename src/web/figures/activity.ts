import type { Capability } from '~/shared/capabilities';
import { type EpicBuckets, type IssueBuckets, type MergeRequestBuckets, population } from '../projections/population';

export interface ActivitySources {
  authoredMergeRequests: MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;
  reviewedMergeRequests: MergeRequestBuckets<{ createdAt: string }>;
  issues: IssueBuckets<{ createdAt: string; closedAt: string | null }>;
  epics?: EpicBuckets<{ createdAt: string; closedAt: string | null }>;
}

interface ContributionWeight {
  label: string;
  weight: number;
  // A run without the capability saw no such event; the weight is withheld rather than quoted as zero.
  capability: Capability | null;
}

const WEIGHT = {
  authoredOpened: { label: 'MR created', weight: 2, capability: null },
  authoredMerged: { label: 'MR merged', weight: 3, capability: null },
  reviewedOpened: { label: 'MR reviewed', weight: 1, capability: null },
  issueOpened: { label: 'Issue created', weight: 1, capability: null },
  issueClosed: { label: 'Issue closed', weight: 2, capability: null },
  epicOpened: { label: 'Epic created', weight: 2, capability: 'epics' },
  epicClosed: { label: 'Epic closed', weight: 3, capability: 'epics' },
} satisfies Record<string, ContributionWeight>;

type ActivityEvent = keyof typeof WEIGHT;

export const CONTRIBUTION_WEIGHTS: readonly ContributionWeight[] = Object.values(WEIGHT);

interface Moment {
  event: ActivityEvent;
  day: string;
  hour: number;
}

const moments = (sources: ActivitySources, year: string | number): Moment[] => {
  const prefix = `${Number(year)}-`;
  const found: Moment[] = [];

  const add = (event: ActivityEvent, timestamp: string | null | undefined): void => {
    if (!timestamp?.startsWith(prefix)) {
      return;
    }
    // The API writes UTC ISO-8601, so day is the `YYYY-MM-DD` and hour the 0–23 the work happened in.
    found.push({ event, day: timestamp.slice(0, 10), hour: Number(timestamp.slice(11, 13)) });
  };

  const { authoredMergeRequests, reviewedMergeRequests, issues, epics } = sources;

  // Both buckets: a date is an aggregate rather than content, so private work counts here too.
  for (const mergeRequest of population(authoredMergeRequests)) {
    add('authoredOpened', mergeRequest.createdAt);
    add('authoredMerged', mergeRequest.mergedAt);
  }

  for (const mergeRequest of population(reviewedMergeRequests)) {
    add('reviewedOpened', mergeRequest.createdAt);
  }

  for (const issue of population(issues)) {
    add('issueOpened', issue.createdAt);
    add('issueClosed', issue.closedAt);
  }

  for (const epic of population(epics)) {
    add('epicOpened', epic.createdAt);
    add('epicClosed', epic.closedAt);
  }

  return found;
};

const weighed = <Key>(events: Moment[], keyOf: (moment: Moment) => Key): Map<Key, number> => {
  const buckets = new Map<Key, number>();

  for (const moment of events) {
    const key = keyOf(moment);
    buckets.set(key, (buckets.get(key) ?? 0) + WEIGHT[moment.event].weight);
  }

  return buckets;
};

const counted = <Key>(keys: Key[]): Map<Key, number> =>
  keys.reduce((buckets, key) => buckets.set(key, (buckets.get(key) ?? 0) + 1), new Map<Key, number>());

const along = (slots: number, buckets: Map<number, number>): number[] =>
  Array.from({ length: slots }, (_, slot) => buckets.get(slot) ?? 0);

const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0);

const peak = (slots: number[]): { slot: number; total: number } => {
  // Callers peak over an axis of fixed length; one with no slots would be named slot -1 here.
  const total = Math.max(...slots, 0);
  return { slot: slots.indexOf(total), total };
};

const monthOf = (day: string): number => Number(day.slice(5, 7)) - 1;

const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

const dayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

export const activityDays = (sources: ActivitySources, year: string | number): Map<string, number> =>
  weighed(moments(sources, year), (moment) => moment.day);

export const activeDayCount = (sources: ActivitySources, year: string | number): number =>
  activityDays(sources, year).size;

export const daysInYear = (year: string | number): number => {
  const y = Number(year);
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
};

const DAY_PARTS = [
  { part: 'night', from: 0 },
  { part: 'morning', from: 6 },
  { part: 'afternoon', from: 12 },
  { part: 'evening', from: 18 },
] as const;

export type DayPart = (typeof DAY_PARTS)[number]['part'];

export const dayPartOf = (hour: number): DayPart =>
  [...DAY_PARTS].reverse().find(({ from }) => hour >= from)?.part ?? 'night';

export interface TimeOfDayFigures {
  hourly: number[];
  peakHour: { hour: number; contributions: number };
  parts: { part: DayPart; contributions: number }[];
  busiestPart: DayPart;
}

export const timeOfDayFigures = (sources: ActivitySources, year: string | number): TimeOfDayFigures => {
  const hourly = along(
    24,
    weighed(moments(sources, year), (moment) => moment.hour),
  );

  const parts = DAY_PARTS.map(({ part, from }, index) => ({
    part,
    contributions: sum(hourly.slice(from, DAY_PARTS[index + 1]?.from ?? 24)),
  }));

  const hour = peak(hourly);

  return {
    hourly,
    peakHour: { hour: hour.slot, contributions: hour.total },
    parts,
    busiestPart: parts[peak(parts.map((part) => part.contributions)).slot].part,
  };
};

export interface BusiestWeekday {
  // 0 is Sunday, as `Date.getUTCDay` numbers them.
  weekday: number;
  contributions: number;
}

const busiestWeekdayOf = (events: Moment[]): BusiestWeekday => {
  const { slot, total } = peak(
    along(
      7,
      weighed(events, (moment) => weekdayOf(moment.day)),
    ),
  );
  return { weekday: slot, contributions: total };
};

const SLOT_HOURS = 3;
const SLOTS = 24 / SLOT_HOURS;

export interface WeekdayFigures {
  cells: { weekday: number; slot: number; contributions: number }[];
  peakCell: number;
  busiestWeekday: BusiestWeekday;
}

export const weekdayFigures = (sources: ActivitySources, year: string | number): WeekdayFigures => {
  const events = moments(sources, year);
  const grid = weighed(events, (moment) => weekdayOf(moment.day) * SLOTS + Math.floor(moment.hour / SLOT_HOURS));

  const cells = along(7 * SLOTS, grid).map((contributions, cell) => ({
    weekday: Math.floor(cell / SLOTS),
    slot: cell % SLOTS,
    contributions,
  }));

  return {
    cells,
    peakCell: peak(cells.map((cell) => cell.contributions)).total,
    busiestWeekday: busiestWeekdayOf(events),
  };
};

export interface Streak {
  days: number;
  from: string;
  to: string;
}

const NO_STREAK: Streak = { days: 0, from: '', to: '' };

export interface StreakFigures {
  activeDays: number;
  consistencyPercent: number;
  longest: Streak;
  current: Streak;
  busiestWeekday: BusiestWeekday;
  busiestMonth: { month: number; activeDays: number };
}

const lastDayOf = (year: string | number, asOf: Date): string => {
  const read = asOf.toISOString().slice(0, 10);
  const yearEnd = `${Number(year)}-12-31`;
  // Unclamped, a year gone by shows no streak; a floor would buy nothing, as no day of it is folded.
  return read < yearEnd ? read : yearEnd;
};

const longestRun = (days: number[], active: string[]): Streak => {
  let longest = NO_STREAK;
  let start = 0;

  for (let index = 0; index < days.length; index++) {
    if (index > 0 && days[index] !== days[index - 1] + 1) {
      start = index;
    }
    if (index - start + 1 > longest.days) {
      longest = { days: index - start + 1, from: active[start], to: active[index] };
    }
  }

  return longest;
};

const runEndingOn = (days: number[], active: string[], reference: number): Streak => {
  // Falls back to the day before: a report read in the small hours would otherwise show no streak.
  const end = days.includes(reference) ? days.indexOf(reference) : days.indexOf(reference - 1);
  if (end < 0) {
    return NO_STREAK;
  }

  let start = end;
  while (start > 0 && days[start - 1] === days[start] - 1) {
    start--;
  }

  return { days: end - start + 1, from: active[start], to: active[end] };
};

export const streakFigures = (sources: ActivitySources, year: string | number, asOf: Date): StreakFigures => {
  const events = moments(sources, year);
  const active = [...weighed(events, (moment) => moment.day).keys()].sort();
  const days = active.map(dayNumber);
  // Days rather than contributions, because the panel offers this figure as a month's worth of them.
  const month = peak(along(12, counted(active.map(monthOf))));

  return {
    activeDays: active.length,
    consistencyPercent: Math.round((active.length / daysInYear(year)) * 100),
    longest: longestRun(days, active),
    current: runEndingOn(days, active, dayNumber(lastDayOf(year, asOf))),
    busiestWeekday: busiestWeekdayOf(events),
    busiestMonth: { month: month.slot, activeDays: month.total },
  };
};

export interface MonthlyFigures {
  mergeRequestsMerged: number[];
  issuesClosed: number[];
  epicsClosed: number[];
  bestMonth: { month: number; delivered: number };
  trend: 'up' | 'down' | 'stable';
}

const monthlyCount = (events: Moment[], event: ActivityEvent): number[] =>
  // A count rather than a weight: three series share one axis, and weighing scales them apart.
  along(12, counted(events.filter((moment) => moment.event === event).map((moment) => monthOf(moment.day))));

export const monthlyFigures = (sources: ActivitySources, year: string | number): MonthlyFigures => {
  const events = moments(sources, year);
  const mergeRequestsMerged = monthlyCount(events, 'authoredMerged');
  const issuesClosed = monthlyCount(events, 'issueClosed');
  const epicsClosed = monthlyCount(events, 'epicClosed');

  const best = peak(mergeRequestsMerged.map((merged, month) => merged + issuesClosed[month] + epicsClosed[month]));
  const [first, second] = [sum(mergeRequestsMerged.slice(0, 6)), sum(mergeRequestsMerged.slice(6))];

  return {
    mergeRequestsMerged,
    issuesClosed,
    epicsClosed,
    bestMonth: { month: best.slot, delivered: best.total },
    trend: second === first ? 'stable' : second > first ? 'up' : 'down',
  };
};
