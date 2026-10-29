import { describe, expect, it } from 'vitest';
import { threshold } from './dither';

describe('threshold', () => {
  it('is the 8×8 ordered-dither matrix, as thresholds in (0, 1), tiled', () => {
    const matrix = Array.from({ length: 64 }, (_, index) => threshold(index % 8, index >> 3));
    expect(matrix.every((value) => value > 0 && value < 1)).toBe(true);
    expect(new Set(matrix).size).toBe(64);
    expect(threshold(9, 10)).toBe(threshold(1, 2));
  });
});
