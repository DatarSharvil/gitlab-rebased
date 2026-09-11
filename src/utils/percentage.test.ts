import { describe, expect, it } from 'vitest';
import { percentageOf } from './percentage';

describe('percentageOf', () => {
  it('reports the part out of a hundred', () => {
    expect(percentageOf(1, 4)).toBe(25);
    expect(percentageOf(3, 3)).toBe(100);
  });

  // Every population on the code page is one a project filter can empty, and an unguarded division
  // puts NaN on the page where the figure goes.
  it('reports nothing rather than NaN over an empty population', () => {
    expect(percentageOf(0, 0)).toBe(0);
  });

  // Rounded here, a caller ranking on the result would be ranking on the rounding.
  it('keeps the precision of the division, so a caller rounds only to print it', () => {
    expect(percentageOf(1, 3)).toBeCloseTo(33.3333, 4);
    expect(percentageOf(1000, 3000)).not.toBe(percentageOf(1001, 3000));
  });
});
