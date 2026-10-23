import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { shownCopy } from './frameCopy';
import { rhythmCopy } from './rhythmFrame';

const FACT =
  'Your heart beats about 100,000 times a day and you never have to think about it. Good rhythm feels effortless.';

const flat = (body: ReturnType<typeof shownCopy>['body']) =>
  body.map((clause) => clause.map((phrase) => (typeof phrase === 'string' ? phrase : phrase.text)).join('')).join(' ');

const year = (monthly: number[], mergesPerWeek: number | null, streakDays: number | null = 9) =>
  shownCopy(
    rhythmCopy({
      monthlyMerges: monthly,
      mergesPerWeek,
      longestStreak: streakDays === null ? null : { days: streakDays, from: '2026-03-02', to: '2026-03-10' },
    }),
  );

describe('the rhythm frame copy', () => {
  it('spells out the weekly beat, then names the month it took off, the peak as the key figure', () => {
    const copy = year([14, 16, 31, 15, 17, 18, 16, 17, 18, 17, 16, 17], 4.07);
    expect(copy.headline).toBe('Your year had a pulse.');
    expect(copy.body).toEqual([
      [{ text: 'Four', key: false }, ' merges a week, steady as a heartbeat.'],
      ['Then ', { text: 'March', key: false }, ': ', { text: '31', key: true }, ', and it took off.'],
    ]);
    expect(copy.fact).toBe(FACT);
    expect(copy.caption).toEqual([
      ['peak', 'march, 31'],
      ['avg', '17.7 / month'],
      ['longest_streak', '9 days'],
    ]);
  });

  it('takes the peak month from the reader’s months, not from the sample', () => {
    expect(flat(year(FIXTURES.engine.figures.monthlyMerges, 4.81).body)).toBe(
      'Five merges a week, steady as a heartbeat. Then September: 34, and it took off.',
    );
    expect(flat(year(FIXTURES.maximum.figures.monthlyMerges, 26.12).body)).toBe(
      'Twenty-six merges a week, steady as a heartbeat. Then March: 186, and it took off.',
    );
  });

  it('says one merge, a beat counted by the month when weekly would round to nothing, and one day', () => {
    expect(flat(year(FIXTURES.mentor.figures.monthlyMerges, 1.27).body)).toBe(
      'One merge a week, steady as a heartbeat. Then June: 11, and it took off.',
    );
    expect(flat(year(FIXTURES.guardian.figures.monthlyMerges, 0.65).body)).toBe(
      'Three merges a month, steady as a heartbeat. Then March: 8, and it took off.',
    );
    expect(flat(year([0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], 0.15, 1).body)).toBe(
      'One merge a month, steady as a heartbeat. Then March: 1, and it took off.',
    );
    expect(year([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0.02, 1).caption).toContainEqual(['longest_streak', '1 day']);
  });

  it('names a peak that rose only a little above the beat without saying it took off', () => {
    expect(flat(year([17, 18, 17, 18, 17, 18, 17, 19, 17, 18, 17, 18], 4.1).body)).toBe(
      'Four merges a week, steady as a heartbeat. August ran highest, at 19.',
    );
  });

  it('drops the beat for a year too quiet to keep one, and names its busiest month alone', () => {
    const { monthlyMerges, mergesPerWeek } = FIXTURES.minimum.figures;
    const copy = year(monthlyMerges, mergesPerWeek, 1);
    expect(flat(copy.body)).toBe('October was your busiest month, with 1 merge.');
    expect(copy.caption).toEqual([
      ['peak', 'october, 1'],
      ['avg', '0.1 / month'],
      ['longest_streak', '1 day'],
    ]);
  });

  it('withholds the beat and the average when the weekly rate could not be read, never counting them as zero', () => {
    const copy = year([2, 3, 8, 4, 3, 2, 1, 3, 4, 2, 1, 1], null, null);
    expect(flat(copy.body)).toBe('March was your busiest month, with 8 merges.');
    expect(copy.caption).toEqual([['peak', 'march, 8']]);
  });

  it('keeps no peak or beat for a year with nothing merged, only the streak the rest of its work kept', () => {
    const { monthlyMerges, mergesPerWeek, longestStreak } = EDGE_CASES.nothingMerged;
    const copy = shownCopy(rhythmCopy({ monthlyMerges, mergesPerWeek, longestStreak }));
    expect(copy.headline).toBe('Your rhythm is still to come.');
    expect(copy.body).toEqual([]);
    expect(copy.caption).toEqual([['longest_streak', '14 days']]);
  });
});
