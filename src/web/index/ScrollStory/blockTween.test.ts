import { describe, expect, it } from 'vitest';
import { type Block, blockShape } from '../BlockLayer/blockLayer';
import { BURST_DISTANCE, passageAt, SCATTER_RADIUS, tweenBlocks } from './blockTween';

describe('the passage between frames', () => {
  // Three frames, each stuck for one 900px viewport of scroll, with a viewport of scroll between them.
  const stretches = [
    { start: 0, end: 540 },
    { start: 1440, end: 2340 },
    { start: 3240, end: 4140 },
  ];

  it('rests on a frame while it is stuck', () => {
    expect(passageAt(1800, stretches, 1)).toEqual({ from: 1, to: 1, progress: 0 });
  });

  it('runs from 0 to 1 over the scroll between one frame coming unstuck and the next sticking', () => {
    expect(passageAt(540, stretches, 1)).toEqual({ from: 0, to: 1, progress: 0 });
    expect(passageAt(765, stretches, 1)).toEqual({ from: 0, to: 1, progress: 0.25 });
    expect(passageAt(3015, stretches, 1)).toEqual({ from: 1, to: 2, progress: 0.75 });
  });

  it('takes a shorter stretch of that scroll, centred on its middle, for a stretch under 1', () => {
    expect(passageAt(2340 + 225, stretches, 0.5)).toEqual({ from: 1, to: 2, progress: 0 });
    expect(passageAt(2340 + 450, stretches, 0.5)).toEqual({ from: 1, to: 2, progress: 0.5 });
    expect(passageAt(2340 + 700, stretches, 0.5)).toEqual({ from: 1, to: 2, progress: 1 });
  });

  it('rests on the first frame before the story and on the last after it', () => {
    expect(passageAt(-50, stretches, 1)).toEqual({ from: 0, to: 0, progress: 0 });
    expect(passageAt(5000, stretches, 1)).toEqual({ from: 2, to: 2, progress: 0 });
  });
});

describe('the blocks between two frames', () => {
  // Every content frame's grid sits in the right column of a 1440px screen from md.
  const square = { x: 900, y: 250, size: 400 };
  const from = blockShape({ value: 39, index: 1, progress: 1, square });
  const to = blockShape({ value: 103, index: 2, progress: 0, square });
  const arriving = 120;
  const tween = (progress: number, shapes: { from?: readonly Block[]; to?: readonly Block[] } = { from, to }) =>
    tweenBlocks({ ...shapes, arriving }, progress, []);

  it('are the outgoing frame’s shape at 0 and the incoming frame’s at 1', () => {
    expect(tween(0)).toEqual(from);
    expect(tween(1)).toEqual(to);
  });

  it('are written into the array given, so scrolling allocates no new blocks', () => {
    const out: Block[] = [];
    const first = tweenBlocks({ from, to, arriving }, 0.3, out);
    const blocks = [...first];
    expect(tweenBlocks({ from, to, arriving }, 0.6, out)).toBe(out);
    expect(out.every((block, index) => block === blocks[index])).toBe(true);
  });

  // Blocks past those lit in either frame are the grid itself.
  const grid = (blocks: readonly Block[]) => blocks.slice(arriving);

  it.each([0.25, 0.5, 0.75])('hold the grid in its cells at %s of the passage', (progress) => {
    const blocks = grid(tween(progress));
    expect(blocks.every((block, index) => block.x === from[index + arriving]?.x)).toBe(true);
    expect(blocks.every((block, index) => block.y === from[index + arriving]?.y)).toBe(true);
  });

  it('never slide the grid between cells, even to a square somewhere else', () => {
    const elsewhere = blockShape({ value: 103, index: 2, progress: 0, square: { x: 140, y: 250, size: 400 } });
    const blocks = grid(tweenBlocks({ from, to: elsewhere, arriving }, 0.5, []));
    const inCell = (block: Block, index: number) =>
      [from, elsewhere].some((shape) => shape[index + arriving]?.x === block.x);
    expect(blocks.every(inCell)).toBe(true);
  });

  it('are the same at a scroll position whichever way the reader scrolled to it', () => {
    const out: Block[] = [];
    tweenBlocks({ from, to, arriving }, 0.9, out);
    expect(tweenBlocks({ from, to, arriving }, 0.4, out)).toEqual(tween(0.4));
  });

  // 39 merge requests light the first 106 blocks of the outgoing grid.
  const departing = (blocks: readonly Block[]) => blocks.slice(0, 106);
  const centre = { x: square.x + square.size / 2, y: square.y + square.size / 2 };
  const fromCentre = (block: Block) =>
    Math.hypot(block.x + block.size / 2 - centre.x, block.y + block.size / 2 - centre.y);

  it('burst the outgoing frame’s lit blocks outward, by no more than the burst distance, still lit in its colour', () => {
    const early = departing(tween(0.12));
    const moved = early.filter((block, index) => block.x !== from[index]?.x);
    expect(moved.length).toBeGreaterThan(10);
    early.forEach((block, index) => {
      const cell = from[index] as Block;
      if (block.x !== cell.x) expect(fromCentre(block)).toBeGreaterThan(fromCentre(cell));
      expect(fromCentre(block) - fromCentre(cell)).toBeLessThanOrEqual(BURST_DISTANCE * square.size + 0.001);
      expect(block).toMatchObject({ colour: '--gl-color-brand-orange-01p', lit: 1 });
    });
  });

  it('fade the outgoing frame’s lit blocks out as they burst', () => {
    const opacities = departing(tween(0.12)).map((block) => block.opacity);
    expect(opacities.some((opacity) => opacity < 1 && opacity > 0)).toBe(true);
    expect(Math.min(...departing(tween(0.5)).map((block) => block.opacity))).toBeLessThan(0.05);
  });

  it('burst the outgoing frame’s lit blocks each with its own delay, so they read as separate pixels', () => {
    const opacities = departing(tween(0.15)).map((block) => block.opacity);
    expect(opacities.some((opacity) => opacity === 1)).toBe(true);
    expect(opacities.some((opacity) => opacity < 1)).toBe(true);
    expect(new Set(opacities).size).toBeGreaterThan(30);
  });

  it('fly the incoming frame’s blocks in to their cells from scattered positions, within the scatter radius', () => {
    const late = tween(0.8).slice(0, arriving);
    const offsets = late.map((block, index) => ({
      dx: block.x - (to[index] as Block).x,
      dy: block.y - (to[index] as Block).y,
      block,
    }));
    const flying = offsets.filter(({ dx, dy, block }) => block.opacity > 0 && Math.hypot(dx, dy) > 1);
    expect(flying.length).toBeGreaterThan(10);
    expect(flying.some(({ dx }) => dx < 0) && flying.some(({ dx }) => dx > 0)).toBe(true);
    expect(flying.some(({ dy }) => dy < 0) && flying.some(({ dy }) => dy > 0)).toBe(true);
    flying.forEach(({ dx, dy, block }) => {
      expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(SCATTER_RADIUS * square.size + 0.001);
      expect(block.colour).toBe('--gl-color-brand-purple-01p');
    });
  });

  it('crossfade the light from the outgoing frame’s colour to the incoming frame’s', () => {
    const lit = blockShape({ value: 103, index: 2, progress: 1, square });
    const shown = (progress: number) =>
      new Set(
        tweenBlocks({ from, to: lit, arriving }, progress, [])
          .filter((block) => block.lit * block.opacity > 0)
          .map((block) => block.colour),
      );
    expect(shown(0.05)).toEqual(new Set(['--gl-color-brand-orange-01p']));
    expect(shown(0.5)).toEqual(new Set(['--gl-color-brand-orange-01p', '--gl-color-brand-purple-01p']));
    expect(shown(0.95)).toEqual(new Set(['--gl-color-brand-purple-01p']));
  });

  const offCell = (blocks: readonly Block[], cells: readonly Block[]) =>
    blocks.filter(
      (block, index) => Math.hypot(block.x - (cells[index] as Block).x, block.y - (cells[index] as Block).y) > 1,
    );

  it('fly every block in from a scattered position after the cover, which has none', () => {
    expect(tween(0, { to }).every((block) => block.opacity === 0)).toBe(true);
    const arriving = tween(0.7, { to });
    expect(offCell(grid(arriving), grid(to)).filter((block) => block.opacity > 0).length).toBeGreaterThan(10);
    expect(tween(1, { to })).toEqual(to);
  });

  it('scatter every block off, fading, before the closing frame, which has none', () => {
    expect(tween(0, { from })).toEqual(from);
    const leaving = grid(tween(0.25, { from }));
    const scattered = offCell(leaving, grid(from));
    expect(scattered.length).toBeGreaterThan(10);
    expect(scattered.every((block) => block.opacity < 1)).toBe(true);
    expect(tween(1, { from }).every((block) => block.opacity === 0)).toBe(true);
  });
});
