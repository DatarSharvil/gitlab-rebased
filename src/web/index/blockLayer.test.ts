import { describe, expect, it } from 'vitest';
import { BLOCK_COUNT, type Block, blockColour, blockShape, litBlocks, shownBlocks, squareIn } from './blockLayer';

describe('the block layer', () => {
  describe('lights, for a frame’s figure', () => {
    it('no block for 0', () => {
      expect(litBlocks(0, 1)).toBe(0);
    });

    it('a few for 1, so a little work still shows: 5 in every 100, as the frames’ grids lit', () => {
      expect(litBlocks(1, 1)).toBe(20);
    });

    it('a share on the log scale the frames used, 39 merge requests lighting 26 in every 100', () => {
      expect(litBlocks(39, 1)).toBe(106);
    });

    it('all 400 blocks at 1,000,000, and no more beyond it', () => {
      expect(BLOCK_COUNT).toBe(400);
      expect(litBlocks(1_000_000, 1)).toBe(400);
      expect(litBlocks(5_000_000, 1)).toBe(400);
    });

    it('as many for a negative figure, such as net lines, as for its distance from 0', () => {
      expect(litBlocks(-871, 1)).toBe(litBlocks(871, 1));
    });

    it('a share that fills with progress, from none at 0 to the whole shape at 1', () => {
      expect(litBlocks(1_000_000, 0)).toBe(0);
      expect(litBlocks(1_000_000, 0.5)).toBe(200);
      expect(litBlocks(1_000_000, 2)).toBe(400);
    });
  });

  it('lights odd frames brand orange and even frames brand purple, the cover being frame 0', () => {
    expect([1, 2, 3, 4, 11].map(blockColour)).toEqual([
      '--gl-color-brand-orange-01p',
      '--gl-color-brand-purple-01p',
      '--gl-color-brand-orange-01p',
      '--gl-color-brand-purple-01p',
      '--gl-color-brand-orange-01p',
    ]);
  });

  describe('shapes a frame', () => {
    const shape = blockShape({ value: 39, index: 2, progress: 1, square: { x: 100, y: 50, size: 200 } });

    it('as a 20 by 20 grid filling the square, each block drawn at 70% of its cell and centred in it', () => {
      expect(shape).toHaveLength(400);
      expect(shape[0]).toMatchObject({ x: 101.5, y: 51.5, size: 7 });
      expect(shape[21]).toMatchObject({ x: 111.5, y: 61.5, size: 7 });
      expect(shape[399]).toMatchObject({ x: 291.5, y: 241.5, size: 7 });
    });

    it('lighting its blocks in reading order from the top left, in the frame’s colour', () => {
      expect(shape.map((block) => block.lit)).toEqual([...Array(106).fill(1), ...Array(294).fill(0)]);
      expect(new Set(shape.map((block) => block.colour))).toEqual(new Set(['--gl-color-brand-purple-01p']));
    });

    it('with every block opaque, so only a transition between frames fades them', () => {
      expect(shape.every((block) => block.opacity === 1)).toBe(true);
    });

    it('into the array given, reusing its blocks, so a scrolled frame allocates none', () => {
      const out: Block[] = [];
      const first = blockShape({ value: 39, index: 2, progress: 0.5, square: { x: 0, y: 0, size: 200 } }, out);
      const block = first[7];
      const again = blockShape({ value: 39, index: 2, progress: 1, square: { x: 100, y: 50, size: 200 } }, out);
      expect(again).toBe(out);
      expect(again[7]).toBe(block);
      expect(again).toEqual(shape);
    });

    it('filling as the frame progresses', () => {
      const half = blockShape({ value: 39, index: 2, progress: 0.5, square: { x: 0, y: 0, size: 200 } });
      expect(half.filter((block) => block.lit).length).toBe(53);
    });
  });

  describe('shows at a scroll position', () => {
    const blocks = { value: 39, label: 'A grid lit in proportion to 39 merge requests shipped' };
    const frames = [{}, { blocks }, { blocks }, {}];
    const starts = [0, 1440, 3240, 5040];

    it('the blocks of the content frame on screen', () => {
      expect(shownBlocks(frames, 1440 + 450, 900, starts)).toBe(1);
      expect(shownBlocks(frames, 3240 - 450, 900, starts)).toBe(2);
    });

    it('no blocks on the cover or the closing frame', () => {
      expect(shownBlocks(frames, 0, 900, starts)).toBeUndefined();
      expect(shownBlocks(frames, 5040, 900, starts)).toBeUndefined();
    });
  });

  it('draws a frame’s blocks in the square its visualisation cell holds, measured from the layer', () => {
    const layer = { left: 0, top: -20, width: 1440, height: 900 };
    expect(squareIn({ left: 800, top: 230, width: 396, height: 396 }, layer)).toEqual({ x: 800, y: 250, size: 396 });
    expect(squareIn({ left: 10, top: 0, width: 300, height: 200 }, layer)).toEqual({ x: 60, y: 20, size: 200 });
  });
});
