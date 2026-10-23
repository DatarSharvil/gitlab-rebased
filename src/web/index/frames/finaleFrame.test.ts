import { describe, expect, it } from 'vitest';
import { FINALE_HEADLINE, finaleFrameCopy, HALFTONE_VIEW, halftoneDots } from './finaleFrame';
import { shownCopy } from './frameCopy';

describe('the finale’s copy', () => {
  it('ends the story on the same words for every reader, with no figure to count or withhold', () => {
    expect(shownCopy(finaleFrameCopy())).toEqual({
      headline: 'The software the world needs is waiting to be built.',
      body: [['You’ve already begun. Keep building.']],
      caption: [],
    });
  });

  it('breaks its headline where the two halftone blocks sit, the words read whole', () => {
    expect(FINALE_HEADLINE).toEqual(['The software', ' the world needs is waiting', ' to be built.']);
    expect(FINALE_HEADLINE.join('')).toBe(finaleFrameCopy().headline);
  });
});

describe('the halftone blocks in the finale’s headline', () => {
  const radii = (mirrored: boolean) =>
    halftoneDots(mirrored)
      .filter(({ y }) => y === 4)
      .map(({ radius }) => radius);

  it('grow their dots from left to right, the second block from right to left', () => {
    const first = radii(false);
    expect(first[0]).toBeCloseTo(1.05);
    expect(first.at(-1)).toBeCloseTo(1.05 + 2.7 * 0.82);
    expect(first).toEqual([...first].sort((a, b) => a - b));
    expect(radii(true)).toEqual([...first].reverse().map((radius) => expect.closeTo(radius, 9)));
  });

  it('sit inside the block’s user space, which the inline SVG stretches over the block', () => {
    expect(HALFTONE_VIEW).toEqual({ width: 144, height: 56 });
    for (const { x, y, radius } of halftoneDots(false)) {
      expect(x - radius).toBeGreaterThanOrEqual(0);
      expect(x + radius).toBeLessThanOrEqual(HALFTONE_VIEW.width);
      expect(y - radius).toBeGreaterThanOrEqual(0);
      expect(y + radius).toBeLessThanOrEqual(HALFTONE_VIEW.height);
    }
  });
});
