import { describe, expect, it } from 'vitest';
import { DOT_SIZE, dotGrid, dotGridLevel, dotOffset } from './dotGrid';
import { blankPageStage } from './frames/blankPageStage';
import { coverStage } from './frames/coverStage';
import { finaleStage } from './frames/finaleStage';
import { stageCells, stageGeometry } from './stage';

const geometry = stageGeometry(1440, 900);

describe('the dot grid', () => {
  it('puts one dot per grid unit, on the stage’s own grid, across the whole screen', () => {
    const dots = dotGrid(geometry, 0);
    const { unit, right, middle } = geometry;
    for (const { x, y } of dots) {
      const column = (x + DOT_SIZE / 2 - right) / unit;
      const row = (y + DOT_SIZE / 2 - middle) / unit;
      expect(column).toBeCloseTo(Math.round(column), 6);
      expect(row).toBeCloseTo(Math.round(row), 6);
    }
    expect(Math.min(...dots.map(({ x }) => x))).toBeLessThanOrEqual(0);
    expect(Math.max(...dots.map(({ x }) => x))).toBeGreaterThanOrEqual(1440 - unit);
    expect(Math.min(...dots.map(({ y }) => y))).toBeLessThanOrEqual(unit);
    expect(Math.max(...dots.map(({ y }) => y))).toBeGreaterThanOrEqual(900 - unit);
  });

  it('shifts every dot by the offset, sideways only', () => {
    const still = dotGrid(geometry, 0);
    const shifted = dotGrid(geometry, 5);
    expect(shifted).toHaveLength(still.length);
    shifted.forEach((dot, index) => {
      expect(dot.x - (still[index]?.x ?? 0)).toBeCloseTo(5, 9);
      expect(dot.y).toBe(still[index]?.y);
    });
  });

  it('drifts with the stage’s horizontal shift and slowly with time, within one grid unit', () => {
    const { unit, right } = geometry;
    expect(dotOffset(geometry, right, 0)).toBe(0);
    expect(dotOffset(geometry, right - 3, 0)).toBeCloseTo(unit - 3, 9);
    expect(dotOffset(geometry, right, 10)).toBeCloseTo(14 % unit, 9);
    for (const time of [0, 3.7, 120, 9_999]) {
      const offset = dotOffset(geometry, geometry.left, time);
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThan(unit);
    }
  });

  it('lands on the same dots after a whole grid unit of shift', () => {
    const offset = dotOffset(geometry, geometry.right + geometry.unit, 0);
    expect(Math.min(offset, geometry.unit - offset)).toBeCloseTo(0, 9);
  });

  describe('shows', () => {
    const cover = coverStage(stageCells(10));
    const blank = blankPageStage(stageCells(10));
    const finale = finaleStage(blank);

    it('nowhere on the Cover, which keeps its own ground', () => {
      expect(dotGridLevel([cover], 0)).toBe(0);
    });

    it('fading in on the frame after the Cover as the Cover’s ground fades out', () => {
      expect(dotGridLevel([cover, blank], 1, 0)).toBe(0);
      expect(dotGridLevel([cover, blank], 1, 0.4)).toBeGreaterThan(0);
      expect(dotGridLevel([cover, blank], 1, 0.4)).toBeLessThan(1);
      expect(dotGridLevel([cover, blank], 1, 0.85)).toBe(1);
    });

    it('in full on every later frame, the Finale included', () => {
      expect(dotGridLevel([cover, blank, blank], 2, 0)).toBe(1);
      expect(dotGridLevel([cover, blank, finale], 2, 0.5)).toBe(1);
    });
  });
});
