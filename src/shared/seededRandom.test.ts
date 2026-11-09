import { describe, expect, it } from 'vitest';
import { rng } from './seededRandom';

describe('the seeded random number generator', () => {
  it('draws the same numbers from the same seed, so a golden master holds', () => {
    const draw = rng(42);
    expect([draw(), draw(), draw()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
    expect(rng(7)()).toBe(0.011704753153026104);
  });

  it('draws within [0, 1)', () => {
    const draw = rng(20261201);
    const draws = Array.from({ length: 1000 }, draw);
    expect(Math.min(...draws)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...draws)).toBeLessThan(1);
  });
});
