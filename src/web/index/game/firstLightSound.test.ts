import { describe, expect, it } from 'vitest';
import { hourPitch } from './firstLightSound';

describe('the First light level sounds', () => {
  it('raises each lit hour a scale step above the one before, from the home note', () => {
    expect([0, 1, 2, 3].map(hourPitch)).toEqual([0, 1, 2, 3].map(hourPitch).toSorted((a, b) => a - b));
    expect(hourPitch(0)).toBe(1);
    expect(hourPitch(3)).toBeCloseTo(1.5, 2);
  });
});
