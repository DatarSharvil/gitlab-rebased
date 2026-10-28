import { describe, expect, it } from 'vitest';
import { campfirePixels } from './campfire';

describe('campfirePixels', () => {
  it('flickers with time, and holds one flame with no embers under reduced motion', () => {
    expect(campfirePixels(1, true)).toEqual(campfirePixels(9, true));
    expect(campfirePixels(1, false)).not.toEqual(campfirePixels(1.5, false));
    expect(campfirePixels(1, false).length).toBeGreaterThan(campfirePixels(1, true).length);
  });

  it('keeps the fire on whole pixels inside its own square', () => {
    for (const time of [0, 0.4, 1.7, 3.3]) {
      for (const { x, y } of campfirePixels(time, false)) {
        expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
        expect(Math.abs(x)).toBeLessThanOrEqual(6);
        expect(y).toBeLessThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(-16);
      }
    }
  });
});
