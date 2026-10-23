import { describe, expect, it } from 'vitest';
import {
  breath,
  cellKey,
  type FrameStage,
  type StageScene,
  stageAt,
  stageCells,
  stageCentreX,
  stageClears,
  stageGeometry,
  stageGrounded,
  stageHaste,
  stagePhases,
  stagePulses,
  stageView,
} from './stage';

describe('the stage', () => {
  describe('holds, for the reader’s merged merge requests', () => {
    it.each([
      [0, { count: 0, perCell: 1 }],
      [1, { count: 1, perCell: 1 }],
      [400, { count: 400, perCell: 1 }],
      [1_400, { count: 350, perCell: 4 }],
      [1_000_000, { count: 400, perCell: 2_500 }],
    ])('%i: one cell each up to 400, above that one cell for every N', (merged, cells) => {
      expect(stageCells(merged)).toEqual(cells);
    });
  });

  it('keys a cell as one merge request, or as the N it stands for once the year outgrows the stage', () => {
    expect(cellKey(stageCells(1))).toBe('each square is one merge request');
    expect(cellKey(stageCells(400))).toBe('each square is one merge request');
    expect(cellKey(stageCells(1_400))).toBe('each square is 4 merge requests');
  });

  describe('presents a frame by its scene', () => {
    const staged = (scene?: StageScene): FrameStage => ({
      label: '',
      side: 'right',
      cells: stageCells(0),
      place: () => {},
      ...(scene ? { scene } : {}),
    });

    it.each([
      [undefined, { haste: 1, pulses: false, clears: false, ground: false }],
      ['cover', { haste: 1, pulses: true, clears: false, ground: true }],
      ['alone', { haste: 1, pulses: true, clears: false, ground: false }],
      ['finale', { haste: 2.6, pulses: false, clears: false, ground: false }],
      ['cleared', { haste: 1, pulses: false, clears: true, ground: false }],
    ] as const)('%s', (scene, presents) => {
      const stage = staged(scene);
      expect({
        haste: stageHaste(stage),
        pulses: stagePulses(stage),
        clears: stageClears(stage),
        ground: stageGrounded(stage),
      }).toEqual(presents);
    });

    it('treats a missing stage as a plain one', () => {
      expect([stageHaste(undefined), stagePulses(undefined), stageClears(undefined), stageGrounded(undefined)]).toEqual(
        [1, false, false, false],
      );
    });
  });

  describe('reads the scroll as a frame and its progress', () => {
    const stretches = [
      { start: 0, end: 900 },
      { start: 800, end: 2700 },
      { start: 2600, end: 4500 },
    ];

    it('starting the next frame while the last one is still leaving, so the lead block carries over', () => {
      expect(stageAt(799, stretches)).toEqual({ frame: 0, progress: expect.closeTo(799 / 900) });
      expect(stageAt(800, stretches)).toEqual({ frame: 1, progress: 0 });
      expect(stageAt(1750, stretches)).toEqual({ frame: 1, progress: 0.5 });
    });

    it('holding the last frame settled past its end, and the first before it starts', () => {
      expect(stageAt(9000, stretches)).toEqual({ frame: 2, progress: 1 });
      expect(stageAt(-50, stretches)).toEqual({ frame: 0, progress: 0 });
      expect(stageAt(0, [])).toEqual({ frame: 0, progress: 0 });
    });
  });

  it('breathes a pulsing lead block 12% either side of its size, once every 2π/1.3 seconds', () => {
    expect(breath(0)).toBe(1);
    expect(breath(Math.PI / 2.6)).toBeCloseTo(1.12);
    expect(breath((3 * Math.PI) / 2.6)).toBeCloseTo(0.88);
    expect(breath((2 * Math.PI) / 1.3)).toBeCloseTo(1);
  });

  it('splits a frame’s progress into the lead block’s hop, the cells’ arrival and the frame’s own action', () => {
    expect(stagePhases(0)).toEqual({ hop: 0, arrive: 0, action: 0 });
    expect(stagePhases(0.5)).toEqual({ hop: 1, arrive: expect.closeTo(0.3226, 4), action: expect.closeTo(0.1538, 4) });
    expect(stagePhases(1)).toEqual({ hop: 1, arrive: 1, action: 1 });
  });

  describe('sits', () => {
    it('beside the copy on a wide screen, a grid unit being 1/14.2 of its half-size', () => {
      expect(stageGeometry(1440, 900)).toEqual({
        width: 1440,
        height: 900,
        mobile: false,
        right: 1036.8,
        left: expect.closeTo(403.2, 6),
        middle: 450,
        unit: expect.closeTo(369 / 14.2, 6),
        cell: expect.closeTo((369 / 14.2) * 0.82, 6),
      });
    });

    it('narrow below Pajamas’ md breakpoint of 768px, where the copy stacks too', () => {
      expect(stageGeometry(767, 900).mobile).toBe(true);
      expect(stageGeometry(768, 900).mobile).toBe(false);
    });

    it('centred under the copy on a narrow screen, never moving sideways', () => {
      const narrow = stageGeometry(390, 844);
      expect(narrow).toMatchObject({ mobile: true, right: 195, left: 195, middle: 844 * 0.68 });
      expect(stageCentreX(narrow, 'right', 'left', 0.5)).toBe(195);
    });

    it('sliding to the side a frame chooses over the first half of that frame', () => {
      const wide = stageGeometry(1440, 900);
      expect(stageCentreX(wide, 'right', 'left', 0)).toBe(wide.right);
      expect(stageCentreX(wide, 'right', 'left', 0.25)).toBeCloseTo((wide.right + wide.left) / 2);
      expect(stageCentreX(wide, 'right', 'left', 0.5)).toBe(wide.left);
      expect(stageCentreX(wide, 'left', 'left', 0.1)).toBe(wide.left);
    });
  });

  describe('tells marks how much room they have, in grid units from the stage centre', () => {
    it('up to the copy beside it on a wide screen, keeping a gutter from the screen edge', () => {
      const wide = stageGeometry(1440, 900);
      expect(stageView(wide, 1440, wide.left, 'left')).toEqual({
        unit: wide.unit,
        left: expect.closeTo((16 - wide.left) / wide.unit, 6),
        right: expect.closeTo((720 - wide.left) / wide.unit, 6),
      });
      expect(stageView(wide, 1440, wide.right, 'right').left).toBeCloseTo((720 - wide.right) / wide.unit);
    });

    it('across the screen under the copy on a narrow one', () => {
      const narrow = stageGeometry(390, 844);
      expect(stageView(narrow, 390, narrow.left, 'left')).toMatchObject({
        left: expect.closeTo((16 - 195) / narrow.unit, 6),
        right: expect.closeTo((374 - 195) / narrow.unit, 6),
      });
    });

    it('with where a mouse or pen points, in the same units', () => {
      const wide = stageGeometry(1440, 900);
      expect(stageView(wide, 1440, wide.left, 'left', { x: wide.left + wide.unit * 2, y: 450 - wide.unit })).toEqual(
        expect.objectContaining({ pointer: { x: expect.closeTo(2, 6), y: expect.closeTo(-1, 6) } }),
      );
    });
  });
});
