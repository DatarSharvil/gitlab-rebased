import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import { ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type StageMark } from '../stage';
import { climbStage } from './climbStage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';

type Pixels = Extract<StageMark, { kind: 'pixels' }>;

const AUGUST = [2, 1, 3, 2, 1, 2, 3, 16, 2, 3, 2, 2];

const pixelMarks = (marks: readonly StageMark[]) => marks.filter((mark): mark is Pixels => mark.kind === 'pixels');

const tallest = ({ pixels }: Pixels) => -Math.min(...pixels.map(({ y }) => y));

describe('the climb’s stage', () => {
  it('raises one mountain per month, the busiest tallest and drawn last', () => {
    const mountains = pixelMarks(marksOf(climbStage({ monthlyMerges: AUGUST }))).slice(0, 12);
    const summit = mountains.pop();
    expect(summit && tallest(summit)).toBe(48);
    expect(Math.max(...mountains.map(tallest))).toBeLessThan(48);
  });

  it('makes a month with more changes stand taller than one with fewer', () => {
    const ranges = pixelMarks(marksOf(climbStage({ monthlyMerges: AUGUST }))).slice(0, 11);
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

  it('keys the heights and puts the stage left of the copy', () => {
    const stage = climbStage({ monthlyMerges: AUGUST });
    expect(stage.side).toBe('left');
    expect(stage.key).toEqual({ y: 8, lines: ['Height = changes per month'] });
  });

  it('raises the sun behind the peak as the room acts, from below the road', () => {
    const stage = climbStage({ monthlyMerges: AUGUST });
    const sunAt = (action: number) => marksOf(stage, { action }).find((mark) => mark.kind === 'sun');
    expect(sunAt(0)?.y).toBeGreaterThan(ROAD_LEVEL);
    expect(sunAt(1)?.y).toBeLessThan(ROAD_LEVEL - 48 * ART);
  });

  it('walks the orange path up the peak’s left face to the summit', () => {
    const marks = pixelMarks(marksOf(climbStage({ monthlyMerges: AUGUST })));
    const path = marks.find((mark) => mark.colour === ORANGE);
    expect(path?.pixels.every(({ x }) => x <= 0)).toBe(true);
    expect(path && tallest(path)).toBeGreaterThan(40);
    expect(
      pixelMarks(marksOf(climbStage({ monthlyMerges: AUGUST }), { action: 0 })).find((mark) => mark.colour === ORANGE)
        ?.pixels,
    ).toEqual([]);
  });

  it('shows twelve low hills and nothing else for a year with nothing merged', () => {
    const stage = climbStage(EDGE_CASES.nothingMerged);
    const marks = marksOf(stage);
    expect(stage.key).toBeUndefined();
    expect(marks.some((mark) => mark.kind === 'sun')).toBe(false);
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
});
