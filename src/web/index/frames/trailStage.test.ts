import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import type { Rgb } from '../palette';
import { ART, CELL, type StageMark } from '../stage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { calendarTiles, fencePixels, streakLabel, trailHeader, trailStage } from './trailStage';

const yearWith = (days: Record<number, number>, longestStreak: { days: number; from: string; to: string } | null) => {
  const dailyContributions = Array.from({ length: 365 }, (_, day) => days[day] ?? 0);
  return {
    contributions: dailyContributions.reduce((sum, count) => sum + count, 0),
    activeDays: dailyContributions.filter((count) => count > 0).length,
    daysSoFar: 365,
    dailyContributions,
    longestStreak,
  };
};

const streakDays = Object.fromEntries(Array.from({ length: 17 }, (_, step) => [307 + step, 3]));
const streakYear = yearWith({ ...streakDays, 15: 2, 40: 12 }, { days: 17, from: '2026-11-04', to: '2026-11-20' });

const warm = ([red, , blue]: Rgb) => red > blue * 1.4;

const squaresOf = (marks: StageMark[]) => marks.filter((mark) => mark.kind === 'square');

describe('the trail’s stage', () => {
  it('lays one tile a day, weeks as columns and Sunday first, as the source does', () => {
    const tiles = calendarTiles(streakYear);
    expect(tiles).toHaveLength(365);
    expect(tiles[0]).toMatchObject({ column: 0, row: 4 });
    expect(tiles[3]).toMatchObject({ column: 1, row: 0 });
    expect(Math.max(...tiles.map(({ column }) => column))).toBe(52);
    expect(squaresOf(marksOf(trailStage(streakYear)))).toHaveLength(365);
  });

  it('heads the calendar with contributions, days explored and the share of the year', () => {
    const year = { ...streakYear, contributions: 495, activeDays: 137, daysSoFar: 365 };
    expect(trailHeader(year)).toEqual(['495 contributions · 137 days explored', '38% of the year']);
    expect(textsOf(trailStage(year))).toEqual(
      expect.arrayContaining(['495 contributions · 137 days explored', '38% of the year', 'J', 'D']),
    );
  });

  it('marks a streak of 5 days or more in orange, with its dates beneath', () => {
    const marks = marksOf(trailStage(streakYear));
    const orange = squaresOf(marks).filter((mark) => warm(mark.colour));
    expect(orange).toHaveLength(17);
    expect(textsOf(trailStage(streakYear))).toContain('▲ 17-day streak, Nov 4–Nov 20');
  });

  it('leaves a short streak unmarked', () => {
    const short = yearWith({ 10: 1, 11: 1, 12: 1 }, { days: 3, from: '2026-01-11', to: '2026-01-13' });
    expect(streakLabel(short.longestStreak)).toBeUndefined();
    expect(squaresOf(marksOf(trailStage(short))).some((mark) => warm(mark.colour))).toBe(false);
  });

  it('shades a busier day lighter', () => {
    const marks = squaresOf(marksOf(trailStage(streakYear)));
    const [quiet, busy] = [marks[15], marks[40]];
    const lightness = (mark: StageMark | undefined) => (mark ? mark.colour[0] + mark.colour[1] + mark.colour[2] : 0);
    expect(lightness(busy)).toBeGreaterThan(lightness(quiet));
  });

  it('reveals the tiles as the room arrives, from the year’s start', () => {
    const lit = (arrive: number) => {
      const fog = squaresOf(marksOf(trailStage(streakYear), { arrive }))[364]?.colour;
      return squaresOf(marksOf(trailStage(streakYear), { arrive })).filter((mark) => mark.colour !== fog).length;
    };
    expect(lit(0.3)).toBeLessThan(lit(1));
    expect(lit(1)).toBe(19);
  });

  it('keeps a quiet calendar for a year with nothing contributed', () => {
    const empty = yearWith({}, null);
    expect(textsOf(trailStage(empty))).toEqual(expect.arrayContaining(['0 contributions · 0 days explored']));
    expect(textsOf(trailStage(empty)).some((text) => text.startsWith('▲'))).toBe(false);
    expect(textsOf(trailStage(EDGE_CASES.nothingMerged)).length).toBeGreaterThan(0);
  });

  it('stands still at time 0', () => {
    const stage = trailStage(FIXTURES.maximum.figures);
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 3 }));
  });

  it('fits 53 weeks and the fence within the room', () => {
    for (const figures of [streakYear, FIXTURES.maximum.figures, FIXTURES.minimum.figures]) {
      for (const mark of marksOf(trailStage(figures))) {
        if (mark.kind === 'square') {
          expect(Math.abs(mark.x) + (mark.size * CELL) / 2).toBeLessThanOrEqual(11);
        }
        expect(mark.y).toBeGreaterThanOrEqual(-13);
        expect(mark.y).toBeLessThanOrEqual(9);
      }
    }
    for (const { x } of fencePixels()) expect(Math.abs(x * ART)).toBeLessThanOrEqual(11);
  });
});
