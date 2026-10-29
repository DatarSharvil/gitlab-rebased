import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import type { Rgb } from '../palette';
import { ART, CELL, type StageMark } from '../stage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { fencePixels, ladderPixels, rimPixels } from './trailClearing';
import { calendarTiles, streakLabel, trailHeader, trailStage } from './trailStage';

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

type Square = StageMark & { kind: 'square'; size: number };

const squaresOf = (marks: StageMark[]) => {
  const squares = marks.filter((mark): mark is Square => mark.kind === 'square');
  const tile = Math.max(...squares.map((mark) => mark.size));
  return squares.filter((mark) => mark.size === tile);
};

const SETTLED = { arrive: 1, action: 1, time: 0, walker: 0 };

const pixelMarksOf = (marks: readonly StageMark[]) =>
  marks.filter((mark): mark is Extract<StageMark, { kind: 'pixels' }> => mark.kind === 'pixels');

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

  it('bevels each lit tile, light on its top left and dark on its bottom right, and dithers the fog', () => {
    const marks = marksOf(trailStage(streakYear)).filter((mark): mark is Square => mark.kind === 'square');
    const face = squaresOf(marks)[40];
    const around = marks.filter(
      (mark) => Math.abs(mark.x - (face?.x ?? 0)) < 0.1 && Math.abs(mark.y - (face?.y ?? 0)) < 0.1,
    );
    const light = around.find((mark) => mark.colour[0] === 255);
    const dark = around.find((mark) => mark.colour[0] === 0);
    expect(light?.x).toBeLessThan(face?.x ?? 0);
    expect(dark?.x).toBeGreaterThan(face?.x ?? 0);
    expect(new Set(marks.map((mark) => mark.colour.join())).size).toBeGreaterThan(5);
  });

  it('frames the calendar with corner brackets and rules the streak beneath it', () => {
    const [brackets, rule] = pixelMarksOf(trailStage(streakYear).marks?.(SETTLED) ?? []);
    expect(brackets?.pixels).toHaveLength(4 * 5);
    expect(rule?.colour).toEqual([252, 109, 38]);
    const short = yearWith({ 10: 1 }, null);
    expect(pixelMarksOf(trailStage(short).marks?.(SETTLED) ?? [])).toHaveLength(1);
  });

  it('sets the calendar in a clearing with a checkered rim, posts with lanterns along the road and a ladder', () => {
    const scenery = trailStage(streakYear).scenery?.(SETTLED) ?? [];
    expect(pixelMarksOf(scenery)).toHaveLength(2);
    expect(scenery.filter((mark) => mark.kind === 'glow')).toHaveLength(3);
    expect(rimPixels().every(({ x, y }) => (x + y) % 2 === 0)).toBe(true);
    expect(rimPixels().some(({ y }) => y === 0)).toBe(false);
    expect(ladderPixels().length).toBeGreaterThan(0);
  });

  it('holds the lanterns still at time 0 and lets them flicker after', () => {
    const stage = trailStage(FIXTURES.maximum.figures);
    const scenery = (time: number) => stage.scenery?.({ ...SETTLED, time });
    expect(stage.marks?.(SETTLED)).toEqual(stage.marks?.({ ...SETTLED, time: 3 }));
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 0 }));
    expect(scenery(1)).not.toEqual(scenery(1.4));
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
    for (const { x, y } of rimPixels()) {
      expect(Math.abs(x * ART)).toBeLessThanOrEqual(11.5);
      expect(5 + y * ART).toBeGreaterThanOrEqual(-13);
    }
  });
});
