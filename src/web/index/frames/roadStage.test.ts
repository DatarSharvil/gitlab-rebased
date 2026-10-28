import { describe, expect, it } from 'vitest';
import { marksOf } from '../../testing/stage';
import { TANUKI_ORANGE } from '../palette';
import { ART, type ArtPixel } from '../stage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { footprintKey, footprints, roadStage, stepUnit } from './roadStage';

const pixelsOf = (totalMergedMRs: number, walker = 0): ArtPixel[] =>
  marksOf(roadStage({ totalMergedMRs }), { walker }).flatMap((mark) => (mark.kind === 'pixels' ? mark.pixels : []));

const lit = (pixels: ArtPixel[]) => pixels.filter(({ colour }) => colour === TANUKI_ORANGE).length / 4;

describe('stepUnit', () => {
  it('counts one change a footprint up to 60, then the smallest batch that keeps to 60', () => {
    expect(stepUnit(1)).toBe(1);
    expect(stepUnit(60)).toBe(1);
    expect(stepUnit(61)).toBe(2);
    expect(stepUnit(121)).toBe(5);
    expect(stepUnit(1362)).toBe(25);
    expect(stepUnit(3001)).toBe(100);
    expect(stepUnit(250_000)).toBe(5000);
  });
});

describe('the road’s stage', () => {
  it('leaves one footprint a merged change, each a 2×2 block', () => {
    expect(footprints(21)).toHaveLength(21);
    expect(pixelsOf(21)).toHaveLength(84);
    expect(roadStage({ totalMergedMRs: 21 }).key?.lines).toEqual(['One footprint = one merged change']);
  });

  it('leaves one footprint a batch once there are more than 60', () => {
    expect(footprints(1362)).toHaveLength(55);
    expect(footprintKey(1362)).toBe('One footprint = 25 merged changes');
    expect(footprintKey(250_000)).toBe('One footprint = 5,000 merged changes');
  });

  it('alternates the footprints above and below the road', () => {
    const [first, second] = footprints(5);
    expect(Math.sign(first?.y ?? 0)).toBe(-1);
    expect(Math.sign(second?.y ?? 0)).toBe(1);
  });

  it('keeps footprints grey until the lead block has walked past them, then lights them orange', () => {
    expect(lit(pixelsOf(21, -24))).toBe(0);
    expect(lit(pixelsOf(21, -5))).toBeGreaterThan(0);
    expect(lit(pixelsOf(21, -5))).toBeLessThan(21);
    expect(lit(pixelsOf(21, 0))).toBe(21);
  });

  it('shows an open road with no footprints and no key for a year with nothing merged', () => {
    const stage = roadStage(EDGE_CASES.nothingMerged);
    expect(marksOf(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
  });

  it('stands still at time 0', () => {
    const stage = roadStage(FIXTURES.maximum.figures);
    expect(marksOf(stage, { time: 0 })).toEqual(marksOf(stage, { time: 4 }));
  });

  it('keeps every footprint behind the lead block and within the room, never overlapping another', () => {
    for (const merged of [1, 2, 21, 59, 60, 61, 1362, 99_999]) {
      const pixels = pixelsOf(merged);
      expect(new Set(pixels.map(({ x, y }) => `${x},${y}`)).size).toBe(pixels.length);
      for (const { x, y } of pixels) {
        expect(x * ART).toBeLessThan(-0.9);
        expect(x * ART).toBeGreaterThanOrEqual(-11);
        expect(Math.abs(y * ART)).toBeLessThan(4);
      }
    }
  });
});
