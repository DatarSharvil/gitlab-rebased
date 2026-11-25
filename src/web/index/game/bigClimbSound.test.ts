import { describe, expect, it } from 'vitest';
import { BIG_CLIMB_SOUNDS, monthPitch } from './bigClimbSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('The big climb level sounds', () => {
  it.each([
    ['ambient', 16],
    ['thinAir', 8],
  ] as const)('loops %s every %i seconds, its last sample meeting its first', (name, seconds) => {
    const sound = BIG_CLIMB_SOUNDS[name];
    const samples = renderSound(sound, sound.rate);

    expect(samples.length).toBe(seconds * sound.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['stone', 'rising', 'peak', 'lift', 'summit'] as const)(
    '%s is audible, never clips and ends in silence',
    (name) => {
      const samples = renderSound(BIG_CLIMB_SOUNDS[name], 44100);

      expect(peakOf(samples)).toBeGreaterThan(0.3);
      expect(peakOf(samples)).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
    },
  );

  it('raises the months a scale step each from January to December', () => {
    const pitches = Array.from({ length: 12 }, (_, month) => monthPitch(month));

    expect(pitches[0]).toBe(1);
    expect(pitches.toSorted((a, b) => a - b)).toEqual(pitches);
    expect(new Set(pitches).size).toBe(12);
    expect(monthPitch(40)).toBe(pitches[11]);
  });
});
