import { describe, expect, it } from 'vitest';
import { dotsOf, focusAt, marksOf, nearest, SETTLED_MOMENT, textsOf, trespassingMarks } from '../../testing/stage';
import { EDGE_CASES, FIXTURES } from '../figureFixtures';
import { ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type StageMark, type StageMoment } from '../stage';
import { climbStage } from './climbStage';

type Pixels = Extract<StageMark, { kind: 'pixels' }>;

const AUGUST = [2, 1, 3, 2, 1, 2, 3, 16, 2, 3, 2, 2];

const pixelMarks = (marks: readonly StageMark[]) => marks.filter((mark): mark is Pixels => mark.kind === 'pixels');

const tallest = ({ pixels }: Pixels) => -Math.min(...pixels.map(({ y }) => y));

const climbMarks = (monthlyMerges: number[], moment: Partial<StageMoment> = {}) =>
  climbStage({ monthlyMerges }).marks?.({ ...SETTLED_MOMENT, ...moment }) ?? [];

const sunOf = (monthlyMerges: number[], action: number) =>
  pixelMarks(climbStage({ monthlyMerges }).scenery?.({ ...SETTLED_MOMENT, action }) ?? [])[0];

describe('the climb’s stage', () => {
  it('raises one mountain per month, the busiest tallest and drawn last', () => {
    const mountains = pixelMarks(climbMarks(AUGUST)).slice(0, 12);
    const summit = mountains.pop();
    expect(summit && tallest(summit)).toBe(48);
    expect(Math.max(...mountains.map(tallest))).toBeLessThan(48);
  });

  it('makes a month with more changes stand taller than one with fewer', () => {
    const ranges = pixelMarks(climbMarks(AUGUST)).slice(0, 11);
    expect(tallest(ranges[0] as Pixels)).toBeLessThan(tallest(ranges.at(-1) as Pixels));
  });

  it('letters the months beneath, the peak’s in orange, and counts the other months above their mountains', () => {
    const marks = marksOf(climbStage({ monthlyMerges: AUGUST }));
    const letters = marks.filter((mark) => mark.kind === 'text' && mark.text.length === 1 && /[A-Z]/.test(mark.text));
    expect(letters.map((mark) => (mark.kind === 'text' ? mark.text : '')).join('')).toBe('JFMAMJJASOND');
    expect(letters[7]?.colour).toEqual(ORANGE);
    expect(textsOf(climbStage({ monthlyMerges: AUGUST })).filter((text) => /^\d+$/.test(text))).toEqual(
      AUGUST.filter((_, month) => month !== 7).map(String),
    );
  });

  it('names the peak month and its changes beside the summit', () => {
    const texts = textsOf(climbStage({ monthlyMerges: AUGUST }));
    expect(texts).toContain('August');
    expect(texts).toContain('16 changes');
  });

  it('keys the heights', () => {
    const stage = climbStage({ monthlyMerges: AUGUST });
    expect(stage.key).toEqual({ lines: ['Height = changes per month'] });
  });

  it('raises the sun behind the peak as the room acts, from below the road', () => {
    expect(sunOf(AUGUST, 0)?.y).toBeGreaterThan(ROAD_LEVEL);
    expect(sunOf(AUGUST, 0)?.pixels).toEqual([]);
    expect(sunOf(AUGUST, 1)?.y).toBeLessThan(ROAD_LEVEL - 48 * ART);
  });

  it('draws the sun as a pixel disc, pale at the core and orange at the edge, with a warm glow', () => {
    const sun = sunOf(AUGUST, 1);
    const at = (x: number, y: number) => sun?.pixels.find((pixel) => pixel.x === x && pixel.y === y)?.colour;
    expect(at(0, 0)).toEqual([255, 240, 230]);
    expect(at(3, 0)).toEqual([255, 201, 166]);
    expect(at(5, 0)).toEqual([252, 109, 38]);
    const glows = (climbStage({ monthlyMerges: AUGUST }).scenery?.(SETTLED_MOMENT) ?? []).filter(
      (mark) => mark.kind === 'glow',
    );
    expect(glows.map((glow) => glow.x)).toEqual([sun?.x, sun?.x].map((x) => (x ?? 0) + ART / 2));
  });

  it('shades the peak lit on the left and dark on the right, with a pale cap of snow', () => {
    const summit = pixelMarks(climbMarks(AUGUST))[11] as Pixels;
    const colourAt = (x: number, y: number) => summit.pixels.find((pixel) => pixel.x === x && pixel.y === y)?.colour;
    expect(colourAt(-1, -46)).toEqual([154, 149, 181]);
    expect(colourAt(-8, -20)).toEqual([94, 88, 120]);
    expect(colourAt(9, -20)).toEqual([71, 66, 94]);
    const shaded = new Set(summit.pixels.filter(({ x, y }) => x > 2 && y > -10).map(({ colour }) => colour.join()));
    expect(shaded).toContain([52, 48, 74].join());
  });

  it('walks the orange path up the peak’s left face to the summit', () => {
    const marks = pixelMarks(climbMarks(AUGUST));
    const path = marks.find((mark) => mark.colour === ORANGE);
    expect(path?.pixels.every(({ x }) => x <= 0)).toBe(true);
    expect(path && tallest(path)).toBeGreaterThan(40);
    expect(pixelMarks(climbMarks(AUGUST, { action: 0 })).find((mark) => mark.colour === ORANGE)?.pixels).toEqual([]);
  });

  it('shows twelve low hills and nothing else for a year with nothing merged', () => {
    const stage = climbStage(EDGE_CASES.nothingMerged);
    const marks = marksOf(stage);
    expect(stage.key).toBeUndefined();
    expect(stage.scenery).toBeUndefined();
    expect(pixelMarks(marks).map(tallest)).toEqual(Array(12).fill(3));
    expect(textsOf(stage).join('')).toBe('JFMAMJJASOND');
  });

  it('holds still at time 0', () => {
    const stage = climbStage(FIXTURES.maximum.figures);
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 0 }));
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 7 }));
  });

  it.each(Object.entries(FIXTURES))('stays within its room for %s', (_, { figures }) => {
    for (const mark of marksOf(climbStage(figures))) {
      const pixels = mark.kind === 'pixels' ? mark.pixels : [{ x: 0, y: 0 }];
      for (const { x, y } of pixels) {
        expect(Math.abs(mark.x + x * ART)).toBeLessThanOrEqual(11);
        expect(mark.y + y * ART).toBeGreaterThanOrEqual(-13);
        expect(mark.y + y * ART).toBeLessThanOrEqual(9);
      }
    }
  });

  it.each(Object.keys(FIXTURES) as (keyof typeof FIXTURES)[])(
    'sits beside the road, clear of it and of the copy, at every size, for %s',
    (fixture) => {
      expect(trespassingMarks(FIXTURES[fixture].figures, 'climb')).toEqual({});
    },
  );
});

describe('the climb’s focus', () => {
  it('rests the lead block on the summit of the busiest month', () => {
    const stage = climbStage(FIXTURES.guardian.figures);
    const dots = dotsOf(stage.marks?.(SETTLED_MOMENT) ?? []);
    const summit = Math.min(...dots.map(({ y }) => y));
    expect(
      nearest(
        focusAt(stage),
        dots.filter(({ y }) => y === summit),
      ),
    ).toBeLessThanOrEqual(ART);
  });

  it('rests among the low hills of a year with no merges', () => {
    expect(focusAt(climbStage({ monthlyMerges: Array(12).fill(0) }))).toBeDefined();
  });
});
