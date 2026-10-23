import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { WHITE } from '../palette';
import { type GridPoint, stageCells, stageGeometry } from '../stage';
import { landingOf } from '../stageTween';
import { coverEyebrow, coverStage } from './coverStage';

const onScreen = (width: number, height: number) => {
  const geometry = stageGeometry(width, height);
  const stage = coverStage(stageCells(212));
  const lead = landingOf(stage, [], geometry) as GridPoint;
  return {
    geometry,
    x: geometry.right + lead.x * geometry.unit,
    y: geometry.middle + lead.y * geometry.unit,
    eyebrow: coverEyebrow(geometry),
  };
};

describe('the cover’s stage', () => {
  it('lays out no cells, whatever the year merged, so the lead block is alone', () => {
    for (const merged of [0, 1, 212, 9_000]) {
      expect(placed(coverStage(stageCells(merged)))).toEqual([]);
    }
  });

  it('sits on the right, as the frame after it does', () => {
    expect(coverStage(stageCells(212)).side).toBe('right');
  });

  it('lets the resting lead block breathe, the one point of light on the page', () => {
    expect(coverStage(stageCells(212)).scene).toBe('cover');
  });

  it('rests the lead block, in white, against the right gutter of a wide screen, level with the eyebrow', () => {
    const { geometry, x, y, eyebrow } = onScreen(1440, 900);
    expect(x + (geometry.cell * 1.2) / 2).toBeCloseTo(1440 - 72);
    expect(y).toBeCloseTo(eyebrow.middle);
    expect(eyebrow.middle).toBe(42);
    expect(landingOf(coverStage(stageCells(212)), [], geometry)?.colour).toEqual(WHITE);
  });

  it('keeps it a full stop after the eyebrow: the eyebrow ends a little over one block to its left', () => {
    const { geometry, x, eyebrow } = onScreen(1440, 900);
    const gap = x - (geometry.cell * 1.2) / 2 - (1440 - eyebrow.right);
    expect(gap).toBeCloseTo(geometry.cell * 1.45);
  });

  it('rests it against the narrower gutter of a phone, level with an eyebrow clear of the action bar', () => {
    const { geometry, x, y, eyebrow } = onScreen(390, 844);
    expect(x + (geometry.cell * 1.2) / 2).toBeCloseTo(390 - 20);
    expect(y).toBeCloseTo(eyebrow.middle);
    expect(eyebrow.middle - 14).toBeGreaterThan(16 + 42);
  });

  it('says what is on the stage for readers who cannot see it, with no key beside it', () => {
    const stage = coverStage(stageCells(0));
    expect(stage.label).toBe('A single square, you, resting after the words Build with GitLab');
    expect(stage.key).toBeUndefined();
  });
});
