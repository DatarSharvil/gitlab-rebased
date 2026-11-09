import { describe, expect, it, vi } from 'vitest';
import { cssSize, fitView, RW, screenRatio, viewOf } from './view';

const rounded = ({ W, H, S }: { W: number; H: number; S: number }) => ({ W, H, S: Math.round(S * 1000) / 1000 });

describe('viewOf, the kit scale rule', () => {
  it.each([
    ['iPhone 15 landscape', 852, 393, 3, { W: 639, H: 295, S: 1.333 }],
    ['iPad landscape', 1180, 820, 2, { W: 472, H: 328, S: 2.5 }],
    ['a 1440 by 900 desktop', 1440, 900, 1, { W: 480, H: 300, S: 3 }],
    ['iPhone SE landscape, no whole scale in the band', 667, 375, 2, { W: 667, H: 375, S: 1 }],
    ['the build notes’ Pixel 8 figures, at a ratio of 2.6', 915, 412, 2.6, { W: 793, H: 358, S: 1.154 }],
    ['Pixel 8 landscape at its real ratio of 2.625', 915, 412, 2.625, { W: 801, H: 361, S: 1.143 }],
  ])('fits %s', (_, width, height, dpr, expected) => {
    expect(rounded(viewOf(width, height, dpr))).toEqual(expected);
  });

  it('puts a whole number of device pixels in every game pixel', () => {
    for (const dpr of [1, 1.5, 2, 2.625, 3]) {
      for (const height of [282, 330, 393, 520, 720, 900, 1440]) {
        const { S } = viewOf(1280, height, dpr);
        expect(Math.abs(S * dpr - Math.round(S * dpr))).toBeLessThan(1e-9);
      }
    }
  });

  it('keeps the logical height between 288 and 420 wherever a whole scale lands in it', () => {
    for (const height of [393, 412, 520, 600, 720, 820, 900, 1080, 1440]) {
      const { H } = viewOf(1280, height, 2);
      expect(H).toBeGreaterThanOrEqual(288);
      expect(H).toBeLessThanOrEqual(420);
    }
  });

  it('takes the scale nearest 300 on a short screen and the larger view on a tall one', () => {
    expect(viewOf(852, 393, 3).H).toBe(295);
    expect(viewOf(1280, 720, 1).H).toBe(360);
  });

  it('measures level geometry from a 480 pixel reference width', () => {
    expect(RW).toBe(480);
  });
});

describe('fitView', () => {
  it('fits an element to the scale rule at the screen’s pixel ratio, its canvas sized in CSS pixels', () => {
    vi.stubGlobal('window', { devicePixelRatio: 1 });
    const view = fitView({ clientWidth: 1440, clientHeight: 900 } as HTMLElement);
    vi.unstubAllGlobals();

    expect({ view, size: cssSize(view) }).toEqual({
      view: { W: 480, H: 300, S: 3 },
      size: { width: '1440px', height: '900px' },
    });
  });

  it('reads a screen with no pixel ratio as one', () => {
    vi.stubGlobal('window', {});
    const ratio = screenRatio();
    vi.unstubAllGlobals();

    expect(ratio).toBe(1);
  });
});
