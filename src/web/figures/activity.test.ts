import { describe, expect, it } from 'vitest';
import {
  type ActivitySources,
  activeDayCount,
  activityDays,
  CONTRIBUTION_WEIGHTS,
  dayPartOf,
  daysInYear,
  monthlyFigures,
  streakFigures,
  timeOfDayFigures,
  weekdayFigures,
} from './activity';

const noMergeRequests = { publicMergeRequests: [], privateMergeRequests: [] };
const noIssues = { publicIssues: [], privateIssues: [] };
const noEpics = { publicEpics: [], privateEpics: [] };

// Fixtures below carry only the fields under test, so overrides are widened here rather
// than at each call site.
const sources = (overrides: Record<string, unknown> = {}): ActivitySources =>
  ({
    authoredMergeRequests: noMergeRequests,
    reviewedMergeRequests: noMergeRequests,
    issues: noIssues,
    epics: noEpics,
    ...overrides,
  }) as unknown as ActivitySources;

const mr = (createdAt: string | null, mergedAt: string | null = null) => ({ createdAt, mergedAt });
const issue = (createdAt: string | null, closedAt: string | null = null) => ({ createdAt, closedAt });

const authored = (...records: ReturnType<typeof mr>[]) =>
  sources({ authoredMergeRequests: { publicMergeRequests: records, privateMergeRequests: [] } });

/** One of each of the seven events, each on a day of its own, so a weight is read off one day. */
const everyEvent = sources({
  authoredMergeRequests: {
    publicMergeRequests: [mr('2026-01-01T09:00:00Z', '2026-01-02T09:00:00Z')],
    privateMergeRequests: [],
  },
  reviewedMergeRequests: { publicMergeRequests: [mr('2026-01-03T09:00:00Z')], privateMergeRequests: [] },
  issues: { publicIssues: [issue('2026-01-04T09:00:00Z', '2026-01-05T09:00:00Z')], privateIssues: [] },
  epics: { publicEpics: [issue('2026-01-06T09:00:00Z', '2026-01-07T09:00:00Z')], privateEpics: [] },
});

/** The same seven events, all on one day, so every weight lands in one figure. */
const everyEventInOneDay = sources({
  authoredMergeRequests: {
    publicMergeRequests: [mr('2026-06-01T09:00:00Z', '2026-06-01T10:00:00Z')],
    privateMergeRequests: [],
  },
  reviewedMergeRequests: { publicMergeRequests: [mr('2026-06-01T11:00:00Z')], privateMergeRequests: [] },
  issues: { publicIssues: [issue('2026-06-01T12:00:00Z', '2026-06-01T13:00:00Z')], privateIssues: [] },
  epics: { publicEpics: [issue('2026-06-01T14:00:00Z', '2026-06-01T15:00:00Z')], privateEpics: [] },
});

/**
 * The same figure under two zones. Every bucket key comes off the UTC timestamp, so a reader west
 * of UTC has to be shown the weekday and month the work happened on rather than theirs.
 */
const under = <Figure>(timezone: string, read: () => Figure): Figure => {
  const reader = process.env.TZ;
  process.env.TZ = timezone;
  try {
    return read();
  } finally {
    // Deleted rather than assigned back, because assigning `undefined` leaves the string
    // "undefined" behind and every later suite in the run reads it as its zone.
    if (reader === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = reader;
    }
  }
};

const WEST = 'America/Los_Angeles';

describe('the reported zone', () => {
  // Every invariance claim below is an equality between two readings of the same data, so it holds
  // trivially if the harness cannot change the zone at all. `Date` re-reads `process.env.TZ`, and
  // this is the reading that proves it: UTC midnight is Sunday in UTC and the Saturday before it
  // in California.
  it('is one the harness can actually switch, or every claim below is vacuous', () => {
    const weekday = () => new Date('2026-03-01T00:00:00Z').getDay();

    expect(under('UTC', weekday)).toBe(0);
    expect(under(WEST, weekday)).toBe(6);
  });
});

describe('activityDays', () => {
  it('counts the day a merge request was opened and the day it merged', () => {
    const days = activityDays(authored(mr('2026-03-01T10:00:00Z', '2026-03-04T10:00:00Z')), 2026);

    expect([...days.keys()].sort()).toEqual(['2026-03-01', '2026-03-04']);
  });

  it('counts private work, because a date is an aggregate not content', () => {
    const days = activityDays(
      sources({
        authoredMergeRequests: {
          publicMergeRequests: [],
          privateMergeRequests: [mr('2026-05-05T10:00:00Z', '2026-05-05T18:00:00Z')],
        },
      }),
      2026,
    );

    expect([...days.keys()]).toEqual(['2026-05-05']);
  });

  it('excludes days outside the reported year', () => {
    const spanning = authored(mr('2025-12-30T10:00:00Z', '2026-01-05T10:00:00Z'));

    expect([...activityDays(spanning, 2026).keys()]).toEqual(['2026-01-05']);
    expect([...activityDays(spanning, 2025).keys()]).toEqual(['2025-12-30']);
  });

  it('counts a day once however many things happened on it', () => {
    const busy = sources({
      authoredMergeRequests: {
        publicMergeRequests: [mr('2026-06-01T09:00:00Z'), mr('2026-06-01T15:00:00Z')],
        privateMergeRequests: [],
      },
      issues: {
        publicIssues: [issue('2026-06-01T11:00:00Z')],
        privateIssues: [],
      },
    });

    expect(activeDayCount(busy, 2026)).toBe(1);
    expect(activityDays(busy, 2026).get('2026-06-01')).toBe(2 + 2 + 1);
  });

  it('weighs each of the seven events it walks', () => {
    expect(Object.fromEntries(activityDays(everyEvent, 2026))).toEqual({
      '2026-01-01': 2, // merge request opened
      '2026-01-02': 3, // merge request merged
      '2026-01-03': 1, // review given
      '2026-01-04': 1, // issue opened
      '2026-01-05': 2, // issue closed
      '2026-01-06': 2, // epic opened
      '2026-01-07': 3, // epic closed
    });
  });

  it('counts issues and epics, not only merge requests', () => {
    const days = activityDays(
      sources({
        issues: {
          publicIssues: [issue('2026-02-02T10:00:00Z', '2026-02-09T10:00:00Z')],
          privateIssues: [],
        },
        epics: {
          publicEpics: [issue('2026-04-04T10:00:00Z')],
          privateEpics: [],
        },
      }),
      2026,
    );

    expect([...days.keys()].sort()).toEqual(['2026-02-02', '2026-02-09', '2026-04-04']);
  });

  it('tolerates absent epics', () => {
    expect(activeDayCount(sources({ epics: undefined }), 2026)).toBe(0);
  });

  it('accepts the year as the string the pages pass', () => {
    const days = activityDays(
      sources({
        issues: {
          publicIssues: [issue('2026-07-07T10:00:00Z')],
          privateIssues: [],
        },
      }),
      '2026',
    );

    expect([...days.keys()]).toEqual(['2026-07-07']);
  });
});

describe('CONTRIBUTION_WEIGHTS', () => {
  // The contribution panel renders this list, so a reader is told what the fold applied. The sum
  // is the cross-check the rendering cannot make, and it closes the case the compiler does not:
  // an event the walk emits without an entry here is a type error, but an entry the walk never
  // emits type-checks, and would be described to the reader against a figure it never moved. It
  // fails here instead — and stays failing until the fixture above exercises the new event.
  it('accounts for every weight the fold applies', () => {
    expect(CONTRIBUTION_WEIGHTS.reduce((total, entry) => total + entry.weight, 0)).toBe(
      activityDays(everyEventInOneDay, 2026).get('2026-06-01'),
    );
  });

  it('names a capability only on the events a run without it could not reach', () => {
    const gated = CONTRIBUTION_WEIGHTS.filter((entry) => entry.capability !== null);

    expect(gated.map((entry) => entry.capability)).toEqual(['epics', 'epics']);
  });
});

describe('timeOfDayFigures', () => {
  const roundTheClock = authored(
    mr('2026-02-01T03:30:00Z', '2026-02-01T09:15:00Z'),
    mr('2026-02-02T14:00:00Z', '2026-02-02T21:45:00Z'),
    mr('2026-02-03T23:59:00Z'),
  );

  it('buckets by the hour of the timestamp, weighed like every other bucket', () => {
    const { hourly } = timeOfDayFigures(roundTheClock, 2026);

    expect(hourly).toHaveLength(24);
    expect(hourly[3]).toBe(2); // one merge request opened
    expect(hourly[9]).toBe(3); // one merged
    expect(hourly[23]).toBe(2); // one opened, unmerged
  });

  // The defect this replaces summed the night hours twice, so night beat every other part and
  // drove the panel's headline whatever the reader's hours were.
  it('splits the day into four parts that sum to the hourly total', () => {
    const { hourly, parts } = timeOfDayFigures(roundTheClock, 2026);

    expect(parts.reduce((total, part) => total + part.contributions, 0)).toBe(
      hourly.reduce((total, hour) => total + hour, 0),
    );
  });

  it('names the parts in clock order, so the four cover the day once each', () => {
    expect(timeOfDayFigures(roundTheClock, 2026).parts.map((part) => part.part)).toEqual([
      'night',
      'morning',
      'afternoon',
      'evening',
    ]);
  });

  // The panel colours each bar by the part its hour falls in. Reading the boundaries off the parts
  // is what keeps the bars and the four totals under them agreeing on where the morning starts.
  it('places every hour of the day in exactly one part', () => {
    const placed = Array.from({ length: 24 }, (_, hour) => dayPartOf(hour));

    expect(placed.slice(0, 6)).toEqual(new Array(6).fill('night'));
    expect(placed.slice(6, 12)).toEqual(new Array(6).fill('morning'));
    expect(placed.slice(12, 18)).toEqual(new Array(6).fill('afternoon'));
    expect(placed.slice(18)).toEqual(new Array(6).fill('evening'));
  });

  it('reads the peak hour and the busiest part off the same buckets', () => {
    const figures = timeOfDayFigures(roundTheClock, 2026);

    expect(figures.peakHour).toEqual({ hour: 9, contributions: 3 });
    expect(figures.busiestPart).toBe('evening');
  });

  it('excludes hours outside the reported year', () => {
    const figures = timeOfDayFigures(authored(mr('2025-02-01T03:30:00Z')), 2026);

    expect(figures.hourly.every((contributions) => contributions === 0)).toBe(true);
  });

  it('reads the same hour whatever zone the page is read in', () => {
    const read = () => timeOfDayFigures(roundTheClock, 2026);

    expect(under('UTC', read)).toEqual(under(WEST, read));
  });

  it('has a peak to name when nothing happened at all', () => {
    expect(timeOfDayFigures(sources(), 2026).peakHour).toEqual({ hour: 0, contributions: 0 });
  });
});

describe('weekdayFigures', () => {
  // 2026-03-01 is a Sunday, so these three land on weekday 0, 1 and 2.
  const acrossTheWeek = authored(
    mr('2026-03-01T01:00:00Z'),
    mr('2026-03-02T04:00:00Z', '2026-03-02T05:00:00Z'),
    mr('2026-03-03T22:00:00Z'),
  );

  it('gives one cell per weekday and three-hour slot', () => {
    const { cells } = weekdayFigures(acrossTheWeek, 2026);

    expect(cells).toHaveLength(7 * 8);
    expect(cells.filter((cell) => cell.contributions > 0)).toEqual([
      { weekday: 0, slot: 0, contributions: 2 },
      { weekday: 1, slot: 1, contributions: 5 },
      { weekday: 2, slot: 7, contributions: 2 },
    ]);
  });

  it('reads its busiest cell off the cells', () => {
    expect(weekdayFigures(acrossTheWeek, 2026).peakCell).toBe(5);
  });

  it('reads the same weekday whatever zone the page is read in', () => {
    const read = () => weekdayFigures(acrossTheWeek, 2026);

    expect(under('UTC', read)).toEqual(under(WEST, read));
  });

  it('excludes weekdays outside the reported year', () => {
    const figures = weekdayFigures(authored(mr('2025-03-01T01:00:00Z')), 2026);

    expect(figures.peakCell).toBe(0);
  });
});

describe('the busiest weekday', () => {
  const acrossTheWeek = authored(
    mr('2026-03-01T01:00:00Z'), // Sunday, one open
    mr('2026-03-02T04:00:00Z', '2026-03-02T05:00:00Z'), // Monday, an open and a merge
    mr('2026-03-09T04:00:00Z'), // Monday again
  );

  it('is the weekday the most contributions landed on', () => {
    expect(weekdayFigures(acrossTheWeek, 2026).busiestWeekday).toEqual({ weekday: 1, contributions: 7 });
  });

  // The defect this replaces: the streak panel counted active days per weekday and the heatmap
  // counted timestamps, so the two named a different favourite day side by side on one page.
  it('is one figure, whichever of the two islands asks for it', () => {
    const asOf = new Date('2026-12-31T00:00:00Z');

    expect(streakFigures(acrossTheWeek, 2026, asOf).busiestWeekday).toEqual(
      weekdayFigures(acrossTheWeek, 2026).busiestWeekday,
    );
  });
});

describe('streakFigures', () => {
  const runOfDays = authored(
    mr('2026-04-01T09:00:00Z'),
    mr('2026-04-02T09:00:00Z'),
    mr('2026-04-03T09:00:00Z'),
    mr('2026-04-10T09:00:00Z'),
  );

  it('measures the longest run of consecutive active days', () => {
    expect(streakFigures(runOfDays, 2026, new Date('2026-12-31T00:00:00Z')).longest).toEqual({
      days: 3,
      from: '2026-04-01',
      to: '2026-04-03',
    });
  });

  it('takes the day it is read on as an argument, so a fixed date gives a fixed streak', () => {
    const run = (asOf: string) => streakFigures(runOfDays, 2026, new Date(asOf)).current;

    expect(run('2026-04-03T20:00:00Z')).toEqual({ days: 3, from: '2026-04-01', to: '2026-04-03' });
    expect(run('2026-04-06T20:00:00Z')).toEqual({ days: 0, from: '', to: '' });
  });

  // A report opened before its reader has got to work would otherwise show a streak of nothing.
  // The run carries the days it reached, so the day of slack that buys is on the page rather than
  // hidden behind a figure the reader has to take on trust.
  it('reaches back a day, and says which days the run it found covers', () => {
    expect(streakFigures(runOfDays, 2026, new Date('2026-04-04T02:00:00Z')).current).toEqual({
      days: 3,
      from: '2026-04-01',
      to: '2026-04-03',
    });
  });

  // The reference day is clamped at the year's end and not at its start. This is the reading that
  // says a floor would buy nothing, so the one-sided clamp is not later "corrected" into two.
  it('reports no current streak for a year that has not begun', () => {
    const activityTheYearBefore = authored(mr('2026-04-01T09:00:00Z'));

    expect(streakFigures(activityTheYearBefore, 2027, new Date('2026-09-10T00:00:00Z')).current).toEqual({
      days: 0,
      from: '',
      to: '',
    });
  });

  // The defect this replaces read the wall clock, so every report of a year gone by showed zero
  // however the year had ended. A closed year's streak is the one it closed on.
  it('reports the streak a past year ended on, however long ago it was read', () => {
    const yearEnd = authored(mr('2024-12-30T09:00:00Z'), mr('2024-12-31T09:00:00Z'));

    expect(streakFigures(yearEnd, 2024, new Date('2026-09-10T00:00:00Z')).current).toEqual({
      days: 2,
      from: '2024-12-30',
      to: '2024-12-31',
    });
  });

  it('counts the active days and what share of the year they are', () => {
    const figures = streakFigures(runOfDays, 2026, new Date('2026-12-31T00:00:00Z'));

    expect(figures.activeDays).toBe(4);
    expect(figures.consistencyPercent).toBe(Math.round((4 / 365) * 100));
  });

  it('names the month the most days were active in', () => {
    const twoMonths = authored(
      mr('2026-04-01T09:00:00Z'),
      mr('2026-05-01T09:00:00Z'),
      mr('2026-05-02T09:00:00Z'),
      mr('2026-05-03T09:00:00Z'),
    );

    expect(streakFigures(twoMonths, 2026, new Date('2026-12-31T00:00:00Z')).busiestMonth).toEqual({
      month: 4,
      activeDays: 3,
    });
  });

  it('reads the same month and weekday whatever zone the page is read in', () => {
    // A UTC-midnight timestamp is the month and weekday before it west of UTC.
    const newYear = authored(mr('2026-01-01T00:00:00Z'));
    const read = () => streakFigures(newYear, 2026, new Date('2026-12-31T00:00:00Z'));

    expect(under('UTC', read)).toEqual(under(WEST, read));
    expect(under(WEST, read).busiestMonth.month).toBe(0);
  });

  it('has figures to report when nothing happened at all', () => {
    const figures = streakFigures(sources(), 2026, new Date('2026-12-31T00:00:00Z'));

    expect(figures).toEqual({
      activeDays: 0,
      consistencyPercent: 0,
      longest: { days: 0, from: '', to: '' },
      current: { days: 0, from: '', to: '' },
      busiestWeekday: { weekday: 0, contributions: 0 },
      busiestMonth: { month: 0, activeDays: 0 },
    });
  });
});

describe('monthlyFigures', () => {
  const overTheYear = sources({
    authoredMergeRequests: {
      publicMergeRequests: [
        mr('2026-01-15T09:00:00Z', '2026-02-01T09:00:00Z'),
        mr('2026-08-15T09:00:00Z', '2026-08-20T09:00:00Z'),
        mr('2026-08-25T09:00:00Z', '2026-08-28T09:00:00Z'),
        mr('2026-09-15T09:00:00Z', '2026-09-20T09:00:00Z'),
      ],
      privateMergeRequests: [],
    },
    issues: { publicIssues: [issue('2026-01-01T09:00:00Z', '2026-02-05T09:00:00Z')], privateIssues: [] },
    epics: { publicEpics: [issue('2026-01-01T09:00:00Z', '2026-08-05T09:00:00Z')], privateEpics: [] },
  });

  // A month's delivery is a count of things delivered, not a weight: three series on one axis are
  // read against each other, and a weight would scale them apart for nothing.
  it('counts what each month delivered, one entry per month of the year', () => {
    const figures = monthlyFigures(overTheYear, 2026);

    expect(figures.mergeRequestsMerged).toEqual([0, 1, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0]);
    expect(figures.issuesClosed).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(figures.epicsClosed).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  });

  it('names the month that delivered most, and which half of the year gathered pace', () => {
    const figures = monthlyFigures(overTheYear, 2026);

    expect(figures.bestMonth).toEqual({ month: 7, delivered: 3 });
    expect(figures.trend).toBe('up');
  });

  it('reads a flat year as neither gathering nor losing pace', () => {
    expect(monthlyFigures(sources(), 2026).trend).toBe('stable');
  });

  it('reads a year that merged more before the summer as losing pace', () => {
    const frontLoaded = authored(mr('2026-02-01T09:00:00Z', '2026-03-01T09:00:00Z'));

    expect(monthlyFigures(frontLoaded, 2026).trend).toBe('down');
  });

  it('excludes months outside the reported year', () => {
    expect(monthlyFigures(overTheYear, 2025).mergeRequestsMerged).toEqual(new Array(12).fill(0));
  });

  it('reads the same month whatever zone the page is read in', () => {
    const read = () => monthlyFigures(overTheYear, 2026);

    expect(under('UTC', read)).toEqual(under(WEST, read));
  });
});

describe('daysInYear', () => {
  it('knows about leap years', () => {
    expect(daysInYear(2026)).toBe(365);
    expect(daysInYear(2024)).toBe(366);
    expect(daysInYear(2000)).toBe(366);
    expect(daysInYear(1900)).toBe(365);
  });
});
