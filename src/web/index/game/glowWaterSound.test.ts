import { describe, expect, it } from 'vitest';
import { budPitch } from './glowWaterSound';

describe('the Glow water level sounds', () => {
  it('gives a bud the same pitch every time, somewhere in the eight steps above the home note', () => {
    const pitches = Array.from({ length: 60 }, (_, bud) => budPitch(bud));

    expect(pitches).toEqual(Array.from({ length: 60 }, (_, bud) => budPitch(bud)));
    expect(Math.min(...pitches)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...pitches)).toBeLessThan(3);
    expect(new Set(pitches).size).toBeGreaterThan(4);
  });
});
