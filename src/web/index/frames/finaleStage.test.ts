import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { COOL, PEACH } from '../palette';
import { type FrameStage, type GridPoint, type StageGeometry, stageCells, stageGeometry, stageHaste } from '../stage';
import { discLayout } from '../stageLayouts';
import { LEAD_SIZE } from '../stageTween';
import { coverStage } from './coverStage';
import { finaleStage } from './finaleStage';

const discBefore = (merged: number): FrameStage => {
  const cells = stageCells(merged);
  return { label: 'a disc', side: 'left', cells, place: discLayout(cells.count), lead: 0 };
};

const onScreen = (width: number, height: number, stage: FrameStage) => {
  const geometry = stageGeometry(width, height);
  const lead = stage.lead as (geometry: StageGeometry) => GridPoint;
  const { x, y } = lead(geometry);
  return { x: geometry.right + x * geometry.unit, y: geometry.middle + y * geometry.unit, cell: geometry.cell };
};

describe('the finale’s stage', () => {
  it('fades every cell where the frame before left it, in the colour it had', () => {
    const last = discBefore(212);
    const out = placed(finaleStage(last));
    expect(out).toHaveLength(212);
    expect(out.map(({ x, y, colour, scale }) => ({ x, y, colour, scale }))).toEqual(
      placed(last).map(({ x, y, colour, scale }) => ({ x, y, colour, scale })),
    );
    expect(out[0]?.colour).toEqual([...COOL]);
    expect(out[211]?.colour).toEqual([...PEACH]);
    expect(out.every(({ alpha }) => alpha === 0)).toBe(true);
  });

  it('fades them 2.6 times faster than cells usually arrive, clearing the stage before the copy is in', () => {
    expect(stageHaste(finaleStage(discBefore(212)))).toBe(2.6);
  });

  it('fades as many cells as the reader merged, one for a first year and 400 at most', () => {
    expect(placed(finaleStage(discBefore(1)))).toHaveLength(1);
    expect(placed(finaleStage(discBefore(4_000)))).toHaveLength(400);
  });

  it('holds no cells when the frame before laid none out', () => {
    expect(placed(finaleStage(discBefore(0)))).toEqual([]);
    expect(placed(finaleStage(undefined))).toEqual([]);
  });

  it('sits on the right, where the story began', () => {
    expect(finaleStage(discBefore(39)).side).toBe('right');
  });

  it('flies the lead block home to the end of the eyebrow, its right edge on the page gutter', () => {
    const wide = onScreen(1440, 900, finaleStage(discBefore(39)));
    expect(wide.x + (LEAD_SIZE * wide.cell) / 2).toBeCloseTo(1440 - 72);
    expect(wide.y).toBeCloseTo(42);
  });

  it.each([
    [1440, 900],
    [390, 844],
  ])('lands at %ix%i on the very point the cover rested it, where the story began', (width, height) => {
    const geometry = stageGeometry(width, height);
    const home = finaleStage(discBefore(39)).lead as (geometry: StageGeometry) => GridPoint;
    const cover = coverStage(stageCells(39)).lead as (geometry: StageGeometry) => GridPoint;
    expect(home(geometry)).toEqual(cover(geometry));
  });

  it('shows no key for the one square left', () => {
    expect(finaleStage(discBefore(39)).key).toBeUndefined();
  });

  it('describes the stage for readers who cannot see it, with or without cells to fade', () => {
    expect(finaleStage(discBefore(39)).label).toBe(
      'The squares fade, and the lead block flies home to the eyebrow where the story began',
    );
    expect(finaleStage(discBefore(0)).label).toBe('The lead block flies home to the eyebrow where the story began');
  });
});
