import { describe, expect, it } from 'vitest';
import { FIRST_LIGHT_SOUNDS, hourPitch } from './firstLightSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the First light level sounds', () => {
  it('loops its ambient track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = FIRST_LIGHT_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['tick', 'hour', 'read'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(FIRST_LIGHT_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('raises each lit hour a scale step above the one before, from the home note', () => {
    expect([0, 1, 2, 3].map(hourPitch)).toEqual([0, 1, 2, 3].map(hourPitch).toSorted((a, b) => a - b));
    expect(hourPitch(0)).toBe(1);
    expect(hourPitch(3)).toBeCloseTo(1.5, 2);
  });
});
