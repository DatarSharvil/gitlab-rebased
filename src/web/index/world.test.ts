import { describe, expect, it } from 'vitest';
import { coverStage } from './frames/coverStage';
import { yourCardStage } from './frames/yourCardStage';
import type { FrameStage, StageSide } from './stage';
import { worldOf } from './world';

const room = (side: StageSide): FrameStage => ({ label: 'a room', side, road: 5 });
const BLANK: FrameStage = { label: '', side: 'right' };
const STAGES = [coverStage(), room('right'), room('left'), room('right'), BLANK, yourCardStage()];

describe('the world', () => {
  it('lays each room on the road 110 cells below the last, the first at row 320', () => {
    expect(worldOf(STAGES, 1440).rooms.map((at) => at?.row)).toEqual([undefined, 320, 430, 540, undefined, undefined]);
  });

  it('runs the road from the first room down to the last, ending there before the blank stage', () => {
    expect(worldOf(STAGES, 1440).road).toEqual({ start: 320, end: 540 });
    expect(worldOf([coverStage(), BLANK, yourCardStage()], 1440).road).toBeUndefined();
  });

  it('leans the road toward each room’s side at its row on a wide screen, 7% of the columns off the middle', () => {
    const { roadX } = worldOf(STAGES, 1440);
    expect([320, 430, 540].map(roadX)).toEqual([137, 103, 137]);
  });

  it('runs the road down a lane hugging the left edge on a phone, 12% across, winding a cell out of it at most', () => {
    const { roadX } = worldOf(STAGES, 390);
    const rows = Array.from({ length: 300 }, (_, index) => 290 + index);
    expect([320, 430, 540].map(roadX)).toEqual([9, 9, 9]);
    expect(rows.filter((row) => Math.abs(roadX(row) - 9) > 1)).toEqual([]);
    expect(new Set(rows.map(roadX)).size).toBeGreaterThan(1);
  });

  it.each([1440, 390])('runs the road straight into a room over the rows its stage asks, at %ipx', (width) => {
    const { roadX } = worldOf([coverStage(), room('right'), { ...room('left'), straight: 42 }, room('right')], width);
    const rows = Array.from({ length: 43 }, (_, index) => 388 + index);
    expect(new Set(rows.map(roadX))).toEqual(new Set([roadX(430)]));
    const winding = worldOf(STAGES, width).roadX;
    expect(new Set(rows.map(winding)).size).toBeGreaterThan(1);
  });

  it.each([1440, 390])('winds at %ipx in whole cells, a cell at most from one row to the next', (width) => {
    const { roadX } = worldOf([...STAGES.slice(0, 2), { ...room('left'), straight: 42 }, ...STAGES.slice(3)], width);
    const columns = Array.from({ length: 700 }, (_, row) => roadX(row));
    expect(columns.filter((column) => !Number.isInteger(column))).toEqual([]);
    expect(columns.filter((column, row) => Math.abs(column - (columns[row - 1] ?? column)) > 1)).toEqual([]);
  });

  it('cuts the screen into columns of 6px cells, and of 5px below the md breakpoint', () => {
    const layout = (width: number) => {
      const { cell, columns, mobile } = worldOf(STAGES, width);
      return { cell, columns, mobile };
    };
    expect(layout(1440)).toEqual({ cell: 6, columns: 240, mobile: false });
    expect(layout(768)).toEqual({ cell: 6, columns: 128, mobile: false });
    expect(layout(767)).toEqual({ cell: 5, columns: 154, mobile: true });
    expect(layout(390)).toEqual({ cell: 5, columns: 78, mobile: true });
  });

  it('centres each room on its own side on a wide screen, the copy taking the other', () => {
    expect(worldOf(STAGES, 1440).rooms.slice(1, 4)).toEqual([
      { row: 320, side: 'right', column: 173 },
      { row: 430, side: 'left', column: 67 },
      { row: 540, side: 'right', column: 173 },
    ]);
  });

  it('centres every room on the full width on a phone, the copy above it', () => {
    expect(worldOf(STAGES, 390).rooms.slice(1, 4)).toEqual([
      { row: 320, side: 'right', column: 39 },
      { row: 430, side: 'right', column: 39 },
      { row: 540, side: 'right', column: 39 },
    ]);
  });
});
