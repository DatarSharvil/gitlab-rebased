import { describe, expect, it } from 'vitest';
import { monthPitch } from './bigClimbSound';

describe('The big climb level sounds', () => {
  it('raises the months a scale step each from January to December', () => {
    const pitches = Array.from({ length: 12 }, (_, month) => monthPitch(month));

    expect(pitches[0]).toBe(1);
    expect(pitches.toSorted((a, b) => a - b)).toEqual(pitches);
    expect(new Set(pitches).size).toBe(12);
    expect(monthPitch(40)).toBe(pitches[11]);
  });
});
