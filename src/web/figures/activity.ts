import type { Capability } from '~/shared/capabilities';
import { type EpicBuckets, type IssueBuckets, type MergeRequestBuckets, population } from '../projections/population';

/**
 * Every figure the overview page reads off the timestamps of the four record families, and the one
 * walk over them they are all folded from.
 *
 * Every bucket key comes off the UTC timestamp, so an hour, a weekday or a month is the one the
 * work happened in rather than the one the reader happens to be in. The API writes UTC ISO-8601,
 * which is what the slicing below reads.
 */

/**
 * The timestamps activity is weighed by, and no other field. Stated as what this reads rather than
 * as the published schemas, so a whole bucket satisfies it and a projection down to these fields
 * satisfies it too — which is what lets a page hand an island the fields it reads and no more.
 */
export interface ActivitySources {
  authoredMergeRequests: MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;
  reviewedMergeRequests: MergeRequestBuckets<{ createdAt: string }>;
  issues: IssueBuckets<{ createdAt: string; closedAt: string | null }>;
  epics?: EpicBuckets<{ createdAt: string; closedAt: string | null }>;
}

/** One kind of thing that counts as a contribution, and what a reader is told it is worth. */
interface ContributionWeight {
  label: string;
  weight: number;
  /**
   * The capability a run needs to reach this kind of record, or null where every run reaches it. A
   * run without it counted no such event because it could see none, which is not the same as there
   * having been none — so the weight is withheld rather than quoted against a figure of zero.
   */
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

/**
 * What the contribution panel tells the reader the fold did, taken from the fold's own table
 * rather than restated beside it: the panel renders these entries, so there is no second copy of a
 * weight for this one to fall out of step with.
 */
export const CONTRIBUTION_WEIGHTS: readonly ContributionWeight[] = Object.values(WEIGHT);

/** One thing that happened, placed on the UTC calendar. */
interface Moment {
  event: ActivityEvent;
  /** The UTC calendar day, `YYYY-MM-DD`. */
  day: string;
  /** The UTC hour, 0–23. */
  hour: number;
}

/**
 * Every event of the reported year, in one walk of the four families. Both buckets of each: a date
 * is an aggregate rather than content, so private work counts towards every figure below.
 */
const moments = (sources: ActivitySources, year: string | number): Moment[] => {
  const prefix = `${Number(year)}-`;
  const found: Moment[] = [];

  const add = (event: ActivityEvent, timestamp: string | null | undefined): void => {
    if (!timestamp?.startsWith(prefix)) {
      return;
    }
    found.push({ event, day: timestamp.slice(0, 10), hour: Number(timestamp.slice(11, 13)) });
  };

  const { authoredMergeRequests, reviewedMergeRequests, issues, epics } = sources;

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

/** The weighted contributions of each bucket, whatever the bucket is keyed by. */
const weighed = <Key>(events: Moment[], keyOf: (moment: Moment) => Key): Map<Key, number> => {
  const buckets = new Map<Key, number>();

  for (const moment of events) {
    const key = keyOf(moment);
    buckets.set(key, (buckets.get(key) ?? 0) + WEIGHT[moment.event].weight);
  }

  return buckets;
};

/** How many of these keys fall in each bucket. */
const counted = <Key>(keys: Key[]): Map<Key, number> =>
  keys.reduce((buckets, key) => buckets.set(key, (buckets.get(key) ?? 0) + 1), new Map<Key, number>());

/** One entry per slot of a fixed axis, in order, whether or not anything landed in it. */
const along = (slots: number, buckets: Map<number, number>): number[] =>
  Array.from({ length: slots }, (_, slot) => buckets.get(slot) ?? 0);

const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0);

/**
 * The fullest slot and how full: the first of them where several hold as much. Every caller peaks
 * over an axis of fixed length, which is the precondition — an axis with no slots has no fullest
 * one, and this would name slot -1.
 */
const peak = (slots: number[]): { slot: number; total: number } => {
  const total = Math.max(...slots, 0);
  return { slot: slots.indexOf(total), total };
};

const monthOf = (day: string): number => Number(day.slice(5, 7)) - 1;

const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

/** Days since the epoch, so the gap between two days is a subtraction. */
const dayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

export const activityDays = (sources: ActivitySources, year: string | number): Map<string, number> =>
  weighed(moments(sources, year), (moment) => moment.day);

export const activeDayCount = (sources: ActivitySources, year: string | number): number =>
  activityDays(sources, year).size;

export const daysInYear = (year: string | number): number => {
  const y = Number(year);
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
};

/** The four stretches the time-of-day panel splits the day into, covering it once each. */
const DAY_PARTS = [
  { part: 'night', from: 0 },
  { part: 'morning', from: 6 },
  { part: 'afternoon', from: 12 },
  { part: 'evening', from: 18 },
] as const;

export type DayPart = (typeof DAY_PARTS)[number]['part'];

/** Which stretch of the day an hour falls in, so a panel colouring one reads no boundary of its own. */
export const dayPartOf = (hour: number): DayPart =>
  [...DAY_PARTS].reverse().find(({ from }) => hour >= from)?.part ?? 'night';

export interface TimeOfDayFigures {
  /** Weighted contributions per UTC hour, 24 entries. */
  hourly: number[];
  peakHour: { hour: number; contributions: number };
  /** The four parts of the day, in clock order, which sum to the hourly total. */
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

/** The weekday the most contributions landed on, read by both islands that name one. */
export interface BusiestWeekday {
  /** 0 is Sunday, as `Date.getUTCDay` numbers them. */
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

/** Three-hour slots, so a week of activity fits a readable grid. */
const SLOT_HOURS = 3;
const SLOTS = 24 / SLOT_HOURS;

export interface WeekdayFigures {
  /** One cell per weekday and three-hour UTC slot, weekday-major. */
  cells: { weekday: number; slot: number; contributions: number }[];
  /** The contributions of the fullest cell, which the grid's colour scale runs to. */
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

/** A run of consecutive active days, and the days it ran between. */
export interface Streak {
  days: number;
  from: string;
  to: string;
}

const NO_STREAK: Streak = { days: 0, from: '', to: '' };

export interface StreakFigures {
  activeDays: number;
  /** Active days as a share of the year, to the nearest whole percent. */
  consistencyPercent: number;
  longest: Streak;
  /** The run in progress on the day the report is read, or on the day the reported year closed. */
  current: Streak;
  busiestWeekday: BusiestWeekday;
  busiestMonth: { month: number; activeDays: number };
}

/**
 * The day the current streak is measured back from: the day the report is read, until the reported
 * year is over and every reading of it is a reading of how that year ended. Without the clamp a
 * report of a year gone by shows no streak at all, however the year ended.
 *
 * Clamped at that end only, deliberately. A year read before it began — a mistyped year, or a
 * report built early — needs no floor: the fold holds no day of that year for a run to reach, so
 * a floor would change nothing.
 */
const lastDayOf = (year: string | number, asOf: Date): string => {
  const read = asOf.toISOString().slice(0, 10);
  const yearEnd = `${Number(year)}-12-31`;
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

/**
 * The run of consecutive active days reaching the reference day, or the day before it: a report
 * read in the small hours would otherwise show a streak of nothing until its reader got to work.
 * The run carries the days it ran between, so a reader shown one that stopped yesterday can see
 * that it did rather than take the reference day on trust.
 */
const runEndingOn = (days: number[], active: string[], reference: number): Streak => {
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
  /** One entry per month of the year, in order, whether or not anything landed in it. */
  mergeRequestsMerged: number[];
  issuesClosed: number[];
  epicsClosed: number[];
  bestMonth: { month: number; delivered: number };
  /** Whether the second half of the year merged more than the first. */
  trend: 'up' | 'down' | 'stable';
}

/**
 * How often one event happened in each month. A count rather than a weight: the three series are
 * read against each other on one axis, and weighing them would scale them apart for nothing.
 */
const monthlyCount = (events: Moment[], event: ActivityEvent): number[] =>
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
