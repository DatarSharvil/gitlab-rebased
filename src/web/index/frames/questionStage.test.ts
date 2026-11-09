import { describe, expect, it } from 'vitest';
import { marksOf } from '../../testing/stage';
import { ARCHETYPE_KEYS } from '../archetype';
import { EDGE_CASES, FIXTURES, linesWithheld } from '../figureFixtures';
import { INK } from '../palette';
import type { ArtPixel } from '../stage';
import { questionStage } from './questionStage';

const pixelsOf = (figures: Parameters<typeof questionStage>[0], action: number): ArtPixel[] =>
  marksOf(questionStage(figures), { action }).flatMap((mark) =>
    mark.kind === 'pixels' && mark.alpha > 0 ? mark.pixels.filter(({ alpha }) => alpha === undefined || alpha > 0) : [],
  );

describe('the question’s room', () => {
  it('stands blank while the question is asked', () => {
    for (const key of ARCHETYPE_KEYS) expect(pixelsOf(FIXTURES[key].figures, 0)).toEqual([]);
  });

  it('builds a different emblem for each archetype by the end of its action', () => {
    const built = ARCHETYPE_KEYS.map((key) => pixelsOf(FIXTURES[key].figures, 1));
    for (const pixels of built) expect(pixels.length).toBeGreaterThan(1000);
    expect(new Set(built.map((pixels) => JSON.stringify(pixels.map(({ x, y }) => [x, y])))).size).toBe(6);
  });

  it('builds from the bottom up', () => {
    const whole = pixelsOf(FIXTURES.mentor.figures, 1);
    const half = pixelsOf(FIXTURES.mentor.figures, 0.5);
    const ys = (pixels: ArtPixel[]) => pixels.map(({ y }) => y);
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(whole.length);
    expect(Math.max(...ys(half))).toBeGreaterThanOrEqual(Math.max(...ys(whole)));
    expect(Math.min(...ys(half))).toBeGreaterThan(Math.min(...ys(whole)));
  });

  it('builds a GitLab tanuki in the emblem’s ink when the archetype is withheld, from the bottom up', () => {
    const withheld = linesWithheld(FIXTURES.guardian).figures;
    const built = pixelsOf(withheld, 1);
    const half = pixelsOf(withheld, 0.5);
    expect(pixelsOf(withheld, 0)).toEqual([]);
    expect(built.length).toBeGreaterThan(1000);
    expect(new Set(built.map(({ colour }) => colour.join(',')))).toEqual(new Set([INK.join(',')]));
    expect(half.length).toBeGreaterThan(0);
    expect(Math.min(...half.map(({ y }) => y))).toBeGreaterThan(Math.min(...built.map(({ y }) => y)));
    const shapes = ARCHETYPE_KEYS.map((key) =>
      JSON.stringify(pixelsOf(FIXTURES[key].figures, 1).map(({ x, y }) => [x, y])),
    );
    expect(shapes).not.toContain(JSON.stringify(built.map(({ x, y }) => [x, y])));
    expect(pixelsOf(EDGE_CASES.nothingMerged, 1).length).toBeGreaterThan(1000);
  });

  it('never names the archetype before Your builder type does', () => {
    for (const key of ARCHETYPE_KEYS) {
      expect(questionStage(FIXTURES[key].figures).label).toBe('An emblem building itself from the bottom up');
    }
    expect(questionStage(linesWithheld(FIXTURES.guardian).figures).label).toBe(
      'An emblem building itself from the bottom up',
    );
  });
});
