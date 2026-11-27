import { describe, expect, it } from 'vitest';
import {
  type ActivitySources,
  activityDays,
  contributionMix,
  dayPartOf,
  monthlyFigures,
  streakFigures,
  timeOfDayFigures,
  weekdayFigures,
} from './activity';

const noMergeRequests = { publicMergeRequests: [], privateMergeRequests: [] };
const noIssues = { publicIssues: [], privateIssues: [] };
const noEpics = { publicEpics: [], privateEpics: [] };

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

const everyEvent = sources({
  authoredMergeRequests: {
    publicMergeRequests: [mr('2026-01-01T09:00:00Z', '2026-01-02T09:00:00Z')],
    privateMergeRequests: [],
  },
  reviewedMergeRequests: { publicMergeRequests: [mr('2026-01-03T09:00:00Z')], privateMergeRequests: [] },
  issues: { publicIssues: [issue('2026-01-04T09:00:00Z', '2026-01-05T09:00:00Z')], privateIssues: [] },
  epics: { publicEpics: [issue('2026-01-06T09:00:00Z', '2026-01-07T09:00:00Z')], privateEpics: [] },
});

const under = <Figure>(timezone: string, read: () => Figure): Figure => {
  const reader = process.env.TZ;
  process.env.TZ = timezone;
  try {
    return read();
  } finally {
    if (reader === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = reader;
    }
  }
};

const WEST = 'America/Los_Angeles';

describe('activityDays', () => {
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

    expect(activityDays(busy, 2026).get('2026-06-01')).toBe(3);
  });

  it('counts each of the seven events it walks as one, as GitLab’s contribution calendar does', () => {
    expect(Object.fromEntries(activityDays(everyEvent, 2026))).toEqual({
      '2026-01-01': 1,
      '2026-01-02': 1,
      '2026-01-03': 1,
      '2026-01-04': 1,
      '2026-01-05': 1,
      '2026-01-06': 1,
      '2026-01-07': 1,
    });
  });
});

const contributed = (rows: [string, string][], items: ActivitySources = sources()) =>
  sources({
    ...items,
    contributions: {
      publicContributions: rows.map(([action, createdAt]) => ({ action, createdAt })),
      privateContributions: [],
    },
  });

describe('activityDays, where the run read contributions', () => {
  it('counts a day with only a comment, or only a push, as active, and each action as one', () => {
    const actions = ['mergeRequestMerged', 'mergeRequestOpened', 'issueClosed', 'issueOpened', 'approved', 'commented', 'pushed', 'design']; // biome-ignore format: one action each
    const days = activityDays(contributed(actions.map((action, day) => [action, `2026-02-0${day + 1}T09:00:00Z`])), 2026); // biome-ignore format: one day each

    expect([...days.values()]).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('dates merge requests and issues by contributions alone, and epics by their own dates', () => {
    const days = activityDays(contributed([], everyEvent), 2026);

    expect(Object.fromEntries(days)).toEqual({ '2026-01-06': 1, '2026-01-07': 1 });
  });

  it('names a month of only comments and approvals the busiest, leaving the strongest on what was delivered', () => {
    const reviewing = contributed(
      [
        ['commented', '2026-03-02T09:00:00Z'],
        ['approved', '2026-03-03T09:00:00Z'],
      ],
      everyEvent,
    );

    expect(monthlyFigures(reviewing, 2026).busiestMonth).toBe(2);
    expect(monthlyFigures(reviewing, 2026).bestMonth).toEqual(monthlyFigures(everyEvent, 2026).bestMonth);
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
    expect(hourly[3]).toBe(2);
    expect(hourly[9]).toBe(3);
    expect(hourly[23]).toBe(2);
  });

  it('splits the day into four parts that sum to the hourly total', () => {
    const { hourly, parts } = timeOfDayFigures(roundTheClock, 2026);

    expect(parts.reduce((total, part) => total + part.contributions, 0)).toBe(
      hourly.reduce((total, hour) => total + hour, 0),
    );
  });

  it('buckets in the timezone it is given, and in UTC without one', () => {
    const lateUtc = authored(mr('2026-02-01T16:30:00Z'));
    expect(timeOfDayFigures(lateUtc, 2026).busiestHour?.hour).toBe(16);
    expect(timeOfDayFigures(lateUtc, 2026, 'America/Los_Angeles').busiestHour?.hour).toBe(8);
    expect(timeOfDayFigures(lateUtc, 2026, 'Asia/Kolkata').busiestHour?.hour).toBe(22);
  });

  it('places every hour of the day in exactly one part', () => {
    const placed = Array.from({ length: 24 }, (_, hour) => dayPartOf(hour));

    expect(placed.slice(0, 6)).toEqual(new Array(6).fill('night'));
    expect(placed.slice(6, 12)).toEqual(new Array(6).fill('morning'));
    expect(placed.slice(12, 18)).toEqual(new Array(6).fill('afternoon'));
    expect(placed.slice(18)).toEqual(new Array(6).fill('evening'));
  });

  it('reads the busiest hour and the busiest part off the same buckets', () => {
    const figures = timeOfDayFigures(roundTheClock, 2026);

    expect(figures.busiestHour).toEqual({ hour: 9, contributions: 3 });
    expect(figures.busiestPart).toBe('evening');
  });

  it('names the busiest hour in the morning while the afternoon is the busiest part', () => {
    const morningSpike = authored(
      mr('2026-03-02T10:05:00Z', '2026-03-02T10:40:00Z'),
      mr('2026-03-03T12:00:00Z'),
      mr('2026-03-04T13:00:00Z'),
      mr('2026-03-05T14:00:00Z'),
      mr('2026-03-06T15:00:00Z'),
    );

    const figures = timeOfDayFigures(morningSpike, 2026);

    expect(figures.busiestHour).toEqual({ hour: 10, contributions: 5 });
    expect(figures.busiestHour && dayPartOf(figures.busiestHour.hour)).toBe('morning');
    expect(figures.busiestPart).toBe('afternoon');
  });

  it('names no busiest hour and no busiest part in a year with no contributions', () => {
    const figures = timeOfDayFigures(roundTheClock, 2025);

    expect(figures.busiestHour).toBeNull();
    expect(figures.busiestPart).toBeNull();
  });

  it('reads the same hour whatever zone the page is read in', () => {
    const read = () => timeOfDayFigures(roundTheClock, 2026);

    expect(under('UTC', read)).toEqual(under(WEST, read));
  });
});

describe('weekdayFigures', () => {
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
});

describe('the busiest weekday', () => {
  const acrossTheWeek = authored(
    mr('2026-03-01T01:00:00Z'),
    mr('2026-03-02T04:00:00Z', '2026-03-02T05:00:00Z'),
    mr('2026-03-09T04:00:00Z'),
  );

  it('is the weekday the most contributions landed on', () => {
    expect(weekdayFigures(acrossTheWeek, 2026).busiestWeekday).toEqual({ weekday: 1, contributions: 7 });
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

  it('reaches back a day, and says which days the run it found covers', () => {
    expect(streakFigures(runOfDays, 2026, new Date('2026-04-04T02:00:00Z')).current).toEqual({
      days: 3,
      from: '2026-04-01',
      to: '2026-04-03',
    });
  });

  it('reports the streak a past year ended on, however long ago it was read', () => {
    const yearEnd = authored(mr('2024-12-30T09:00:00Z'), mr('2024-12-31T09:00:00Z'));

    expect(streakFigures(yearEnd, 2024, new Date('2026-09-10T00:00:00Z')).current).toEqual({
      days: 2,
      from: '2024-12-30',
      to: '2024-12-31',
    });
  });

  it('counts the active days and what share of the year so far they are', () => {
    expect(streakFigures(runOfDays, 2026, new Date('2026-04-10T20:00:00Z'))).toMatchObject({
      activeDays: 4,
      consistencyPercent: 4,
      yearSoFar: true,
    });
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

  it('has figures to report when nothing happened at all', () => {
    const figures = streakFigures(sources(), 2026, new Date('2026-12-31T00:00:00Z'));

    expect(figures).toEqual({
      activeDays: 0,
      consistencyPercent: 0,
      yearSoFar: false,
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

  it('withholds the busiest month where the run read no contributions, rather than date it by items', () => {
    expect(monthlyFigures(overTheYear, 2026).busiestMonth).toBeNull();
  });

  it('reads a flat year as neither gathering nor losing pace', () => {
    expect(monthlyFigures(sources(), 2026).trend).toBe('stable');
  });

  it('reads a year that merged more before the summer as losing pace', () => {
    const frontLoaded = authored(mr('2026-02-01T09:00:00Z', '2026-03-01T09:00:00Z'));

    expect(monthlyFigures(frontLoaded, 2026).trend).toBe('down');
  });

  it('reads the same month whatever zone the page is read in', () => {
    const read = () => monthlyFigures(overTheYear, 2026);

    expect(under('UTC', read)).toEqual(under(WEST, read));
  });
});

describe('contributionMix', () => {
  it('counts pushes, comments, approvals and merges, and folds every other action into the rest', () => {
    const year = contributed([
      ['pushed', '2026-01-01T09:00:00Z'],
      ['pushed', '2026-01-02T09:00:00Z'],
      ['pushed', '2026-01-03T09:00:00Z'],
      ['commented', '2026-02-01T09:00:00Z'],
      ['commented', '2026-02-02T09:00:00Z'],
      ['approved', '2026-03-01T09:00:00Z'],
      ['mergeRequestMerged', '2026-04-01T09:00:00Z'],
      ['mergeRequestOpened', '2026-04-01T08:00:00Z'],
      ['issueOpened', '2026-05-01T09:00:00Z'],
      ['design', '2026-06-01T09:00:00Z'],
    ]);

    expect(contributionMix(year, 2026)).toEqual([
      { slice: 'pushed', contributions: 3 },
      { slice: 'commented', contributions: 2 },
      { slice: 'approved', contributions: 1 },
      { slice: 'mergeRequestMerged', contributions: 1 },
      { slice: 'rest', contributions: 3 },
    ]);
  });

  it('counts private work and only the reported year', () => {
    const year = sources({
      contributions: {
        publicContributions: [
          { action: 'pushed', createdAt: '2025-12-31T23:00:00Z' },
          { action: 'pushed', createdAt: '2026-01-01T00:00:00Z' },
        ],
        privateContributions: [{ action: 'pushed', createdAt: '2026-07-01T09:00:00Z' }],
      },
    });

    expect(contributionMix(year, 2026)?.[0]).toEqual({ slice: 'pushed', contributions: 2 });
  });

  it('has no slice for an action the year lacks, and so nothing at all for an empty year', () => {
    const commentsOnly = contributed([['commented', '2026-02-01T09:00:00Z']]);

    expect(contributionMix(commentsOnly, 2026)).toEqual([{ slice: 'commented', contributions: 1 }]);
    expect(contributionMix(contributed([['pushed', '2025-06-01T09:00:00Z']]), 2026)).toEqual([]);
  });

  it('has no mix where the run read no contributions, rather than an empty one', () => {
    expect(contributionMix(everyEvent, 2026)).toBeNull();
  });
});
