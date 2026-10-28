import { describe, expect, it } from 'vitest';
import { placed } from '../../testing/stage';
import { ORANGE, PURPLE } from '../palette';
import { CELL, stageCells } from '../stage';
import { FIXTURES, type StoryFixture } from './figureFixtures';
import { standingStone, yourMarkStage } from './yourMarkStage';

const stageOf = ({ figures }: StoryFixture) => yourMarkStage(stageCells(figures.totalMergedMRs), figures);

describe('the your-mark stage', () => {
  it('sits beside the copy on the right', () => {
    expect(stageOf(FIXTURES.pioneer).side).toBe('right');
  });

  it('lands the lead block on the top of the imprint', () => {
    const stage = stageOf(FIXTURES.pioneer);
    const cells = placed(stage);
    const top = Math.min(...cells.map(({ y }) => y));
    expect(cells[stage.lead as number]?.y).toBe(top);
  });

  it('orders cells outward, so a cell keeps a like radius from the frame before', () => {
    const radii = placed(stageOf(FIXTURES.maximum)).map(({ x, y }) => Math.hypot(x, y));
    expect(radii).toEqual([...radii].sort((a, b) => a - b));
  });

  it('draws the symbol full size and the ring smaller, coloured orange through pink to purple along one axis', () => {
    const cells = placed(stageOf(FIXTURES.maximum));
    expect(new Set(cells.map(({ scale }) => scale))).toEqual(new Set([1, 0.62]));
    const reds = cells.map(({ colour }) => colour[0]);
    expect(Math.max(...reds)).toBeLessThanOrEqual(ORANGE[0]);
    expect(Math.min(...reds)).toBeGreaterThanOrEqual(PURPLE[0]);
  });

  it('passes a shimmer over the imprint once, gone again when the frame settles', () => {
    const stage = stageOf(FIXTURES.pioneer);
    const before = placed(stage, 0);
    const during = placed(stage, 0.7);
    const after = placed(stage, 1);
    expect(after).toEqual(before);
    expect(during.some((cell, index) => cell.scale > (after[index]?.scale ?? 0))).toBe(true);
  });

  it('keys a cell, and the ring’s marks, in plain words', () => {
    expect(stageOf(FIXTURES.pioneer).key?.lines.map(({ text }) => text)).toEqual([
      'each square is one merge request',
      'in the ring, a square is a month you mostly shipped,',
      'an x one you mostly reviewed, a dot a quiet one',
    ]);
  });

  it('describes the imprint for readers who cannot see it', () => {
    expect(stageOf(FIXTURES.pioneer).label).toBe(
      'The Pioneer’s rocket inside a ring of your twelve months, in 59 squares, each square is one merge request: 9 months mostly shipped, 3 mostly reviewed',
    );
  });

  it('draws only the ring, and says so, when the archetype was withheld', () => {
    const stage = stageOf(FIXTURES.sparse);
    expect(stage.label).toMatch(/^A ring of your twelve months, in 21 squares/);
    expect(placed(stage).every(({ scale }) => scale === 0.62)).toBe(true);
  });

  it('raises a standing stone behind the imprint, wide enough to hold it', () => {
    const cells = [
      { x: -4, y: -3, scale: 1, alpha: 1, colour: [0, 0, 0] as [number, number, number] },
      { x: 4, y: 5, scale: 1, alpha: 1, colour: [0, 0, 0] as [number, number, number] },
    ];
    const stone = standingStone(cells);
    expect(stone?.x).toBe(0);
    expect((stone?.size ?? 0) * CELL).toBeGreaterThan(8);
    expect((stone?.size ?? 0) * CELL * (15 / 14)).toBeGreaterThan(8);
    expect(standingStone([])).toBeUndefined();
  });
});
