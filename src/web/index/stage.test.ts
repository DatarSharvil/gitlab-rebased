import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  artPixel,
  type FrameStage,
  type StageScene,
  stageAt,
  stageCentreX,
  stageClears,
  stageGeometry,
  stageGrounded,
} from './stage';

describe('the stage', () => {
  it('swaps in a stage’s narrow key and marks below md, and keeps the rest', () => {
    const stage: FrameStage = {
      label: 'A room',
      side: 'left',
      key: { lines: ['wide'] },
      narrow: { key: { lines: ['narrow'] } },
    };
    expect(stageAt(stage, false)).toBe(stage);
    expect(stageAt(stage, true)).toMatchObject({ label: 'A room', side: 'left', key: { lines: ['narrow'] } });
    expect(stageAt({ label: 'Bare' }, true)).toEqual({ label: 'Bare' });
  });

  describe('presents a frame by its scene', () => {
    const staged = (scene?: StageScene): FrameStage => ({ label: '', side: 'right', ...(scene ? { scene } : {}) });

    it.each([
      [undefined, { clears: false, ground: false }],
      ['cover', { clears: false, ground: true }],
      ['cleared', { clears: true, ground: false }],
    ] as const)('%s', (scene, presents) => {
      const stage = staged(scene);
      expect({ clears: stageClears(stage), ground: stageGrounded(stage) }).toEqual(presents);
    });

    it('treats a missing stage as a plain one', () => {
      expect([stageClears(undefined), stageGrounded(undefined)]).toEqual([false, false]);
    });
  });

  it('draws a room’s art in whole pixels of about a quarter unit, never under two', () => {
    expect(artPixel(stageGeometry(1440, 900))).toBe(6);
    expect(artPixel(stageGeometry(390, 844))).toBe(4);
    expect(artPixel(stageGeometry(200, 200))).toBe(2);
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

    it('narrow below the @gitlab/ui preset’s md breakpoint, where the copy stacks too', () => {
      const md = Number.parseInt(createRequire(import.meta.url)('@gitlab/ui/tailwind.defaults.js').theme.screens.md);
      expect(stageGeometry(md - 1, 900).mobile).toBe(true);
      expect(stageGeometry(md, 900).mobile).toBe(false);
    });

    it('centred under the copy on a narrow screen, a grid unit being 1/14.2 of 55% of its width, never moving sideways', () => {
      const narrow = stageGeometry(390, 844);
      expect(narrow).toMatchObject({ mobile: true, right: 390 * 0.5, left: 390 * 0.5, middle: 844 * 0.68 });
      expect(narrow.unit).toBeCloseTo((390 * 0.55) / 14.2, 6);
      expect(stageCentreX(narrow, 'right', 'left', 0.5)).toBe(390 * 0.5);
    });

    it('sliding to the side a frame chooses over the first half of that frame', () => {
      const wide = stageGeometry(1440, 900);
      expect(stageCentreX(wide, 'right', 'left', 0)).toBe(wide.right);
      expect(stageCentreX(wide, 'right', 'left', 0.25)).toBeCloseTo((wide.right + wide.left) / 2);
      expect(stageCentreX(wide, 'right', 'left', 0.5)).toBe(wide.left);
      expect(stageCentreX(wide, 'left', 'left', 0.1)).toBe(wide.left);
    });
  });
});
