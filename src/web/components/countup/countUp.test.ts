import { describe, expect, it } from 'vitest';
import { countedAt } from './countUp';

const linear = (t: number) => t;

describe('countedAt', () => {
  it('counts from zero to the figure over the duration', () => {
    const timing = { duration: 1000, ease: linear };

    expect(countedAt(200, 0, 0, timing)).toBe(0);
    expect(countedAt(200, 0, 250, timing)).toBe(50);
    expect(countedAt(200, 0, 1000, timing)).toBe(200);
    expect(countedAt(200, 0, 5000, timing)).toBe(200);
  });

  it('holds at zero through the delay, and staggers each later figure', () => {
    const timing = { duration: 100, delay: 800, stagger: 60, ease: linear };

    expect(countedAt(10, 0, 800, timing)).toBe(0);
    expect(countedAt(10, 0, 850, timing)).toBe(5);
    expect(countedAt(10, 2, 920, timing)).toBe(0);
    expect(countedAt(10, 2, 970, timing)).toBe(5);
  });

  it('eases the count', () => {
    expect(countedAt(100, 0, 500, { duration: 1000, ease: (t) => t * t })).toBe(25);
  });
});
