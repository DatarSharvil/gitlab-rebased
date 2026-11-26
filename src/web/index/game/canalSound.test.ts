import { describe, expect, it } from 'vitest';
import { CANAL_SOUNDS, pipePitch } from './canalSound';
import { soundSeconds } from './runnerSound';

describe('The canal level sounds', () => {
  it('gives the merge to main the longest sound in the level', () => {
    expect(soundSeconds(CANAL_SOUNDS.merged)).toBeGreaterThan(4);
  });

  it('raises the pipes a scale step each, the first on the home note and the fifth under an octave above it', () => {
    const pitches = Array.from({ length: 5 }, (_, pipe) => pipePitch(pipe));

    expect(pitches[0]).toBe(1);
    expect(pitches.toSorted((a, b) => a - b)).toEqual(pitches);
    expect(new Set(pitches).size).toBe(5);
    expect(pipePitch(4)).toBeLessThan(2);
    expect(pipePitch(9)).toBe(pitches[4]);
  });
});
