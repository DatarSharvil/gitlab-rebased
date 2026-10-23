import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { shownCopy } from './frameCopy';
import { bestTracks, everydayLength, personalBestsFrameCopy } from './personalBestsFrame';

const text = (figures: Parameters<typeof personalBestsFrameCopy>[0]) => {
  const copy = shownCopy(personalBestsFrameCopy(figures));
  return {
    headline: copy.headline,
    body: copy.body
      .map((clause) => clause.map((phrase) => (typeof phrase === 'string' ? phrase : phrase.text)).join(''))
      .join(' '),
    caption: copy.caption,
  };
};

const PROTOTYPE = {
  fastestMergeHours: 14 / 60,
  medianMergeHours: 2.1 * 24,
  longestStreak: { days: 9, from: '2026-03-02', to: '2026-03-10' },
  medianStreakDays: 3,
  longestOpen: { days: 214 },
  medianOpenDays: 6,
};

describe('the Personal bests frame copy', () => {
  it('reads the prototype’s line with the reader’s own bests', () => {
    expect(text(PROTOTYPE)).toEqual({
      headline: 'You went farther than ever.',
      body: 'A merge in 14 minutes. A streak of 9 days. And one that took 214 days, about the length of a trip to Mars. You stuck with it, and you got there.',
      caption: [
        ['fastest_merge', '14 min'],
        ['longest_streak', '9 days'],
        ['longest_haul', '214 days'],
      ],
    });
  });

  it('makes the fastest merge the key figure', () => {
    const [first] = shownCopy(personalBestsFrameCopy(PROTOTYPE)).body;
    expect(first).toContainEqual({ text: '14', key: true });
  });

  it('hands the key figure to the first best shown when the fastest merge is left out', () => {
    const [first, second] = shownCopy(personalBestsFrameCopy({ ...PROTOTYPE, fastestMergeHours: null })).body;
    expect(first).toContainEqual({ text: '9', key: true });
    expect(second).toContainEqual({ text: '214', key: false });
  });

  it('speaks in hours or days when the fastest merge took that long, and in the singular for one', () => {
    expect(text(FIXTURES.minimum.figures).body).toBe(
      'A merge in 1.1 days. A streak of 1 day. And one that took 1.1 days. You stuck with it, and you got there.',
    );
    expect(text({ ...PROTOTYPE, fastestMergeHours: 1 / 60 }).body).toMatch(/^A merge in 1 minute\./);
    expect(text({ ...PROTOTYPE, fastestMergeHours: 4.5 }).body).toMatch(/^A merge in 4.5 hours\./);
  });

  it.each([0, 30 / 3600])('says a %f-hour merge took under a minute, never a floored minute', (fastestMergeHours) => {
    const copy = text({ ...PROTOTYPE, fastestMergeHours });
    expect(copy.body).toMatch(/^A merge in under a minute\./);
    expect(copy.caption[0]).toEqual(['fastest_merge', 'under 1 min']);
    expect(bestTracks({ ...PROTOTYPE, fastestMergeHours })[0]?.best).toBe('under 1 min');
  });

  it('scales the everyday comparison with the haul, or drops it', () => {
    expect(everydayLength(3)).toBe('about as long as Apollo 11 took to reach the Moon');
    expect(everydayLength(29.5)).toBe('about one full turn of the Moon’s phases');
    expect(everydayLength(91)).toBe('about the length of a season');
    expect(everydayLength(188.6)).toBe('about the length of a trip to Mars');
    expect(everydayLength(365)).toBe('about one trip around the Sun');
    expect(everydayLength(47.8)).toBeUndefined();
    expect(text(FIXTURES.artisan.figures).body).toContain('took 30 days, about one full turn of the Moon’s phases.');
    expect(text(FIXTURES.engine.figures).body).toContain('took 48 days. You stuck');
  });

  it('leaves out each best the run has no figure for', () => {
    expect(text(EDGE_CASES.nothingMerged)).toEqual({
      headline: 'You went farther than ever.',
      body: 'A streak of 14 days.',
      caption: [['longest_streak', '14 days']],
    });
    expect(text({ ...PROTOTYPE, fastestMergeHours: null, longestStreak: null }).body).toBe(
      'One merge request took 214 days, about the length of a trip to Mars. You stuck with it, and you got there.',
    );
  });

  it('says the bests are still ahead when there are none', () => {
    expect(text({ ...EDGE_CASES.nothingMerged, longestStreak: null, medianStreakDays: null })).toEqual({
      headline: 'Your bests are still ahead.',
      body: '',
      caption: [],
    });
  });
});

describe('the personal-best tracks', () => {
  it('measures each best against the usual, as a multiple', () => {
    expect(bestTracks(PROTOTYPE).map(({ name, best, usual, delta }) => [name, best, usual, delta])).toEqual([
      ['fastest merge', '14 min', 'usual 2.1 days', '▲ 216× faster than usual'],
      ['longest streak', '9 days', 'usual 3 days', '▲ 3× your usual'],
      ['longest haul', '214 days', 'usual 6 days', '▲ 36× your usual'],
    ]);
  });

  it('shows a track only when both its best and its usual exist', () => {
    expect(bestTracks({ ...PROTOTYPE, medianMergeHours: null, longestOpen: null }).map(({ id }) => id)).toEqual([
      'streak',
    ]);
  });

  it('says a best is the usual when they match, rather than claim one times', () => {
    expect(bestTracks(FIXTURES.minimum.figures).map(({ delta }) => delta)).toEqual([
      'right on your usual',
      'right on your usual',
      'right on your usual',
    ]);
    expect(bestTracks({ ...PROTOTYPE, medianStreakDays: 6 })[1]?.delta).toBe('▲ 1.5× your usual');
  });

  it('places the best farther from the usual the bigger the multiple', () => {
    const [merge, streak, haul] = bestTracks(PROTOTYPE);
    expect([merge?.usualAt, merge?.bestAt, streak?.bestAt, haul?.bestAt]).toEqual([1, 11, 3, 8]);
    expect(bestTracks(FIXTURES.minimum.figures).map(({ bestAt }) => bestAt)).toEqual([2, 2, 2]);
  });

  it('never divides by a zero-length merge', () => {
    const [merge] = bestTracks({ ...PROTOTYPE, fastestMergeHours: 0 });
    expect(merge?.best).toBe('under 1 min');
    expect(merge?.delta).toBe('▲ 3,024× faster than usual');
  });
});
