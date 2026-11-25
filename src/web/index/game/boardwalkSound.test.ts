import { describe, expect, it } from 'vitest';
import { BOARDWALK_SOUNDS, plankPitch } from './boardwalkSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Boardwalk level sounds', () => {
  it('loops its ambient track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = BOARDWALK_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['plank', 'laid'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(BOARDWALK_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('walks the planks up the five scale steps and starts again', () => {
    const pitches = [0, 1, 2, 3, 4, 5].map(plankPitch);

    expect(pitches[0]).toBe(1);
    expect(pitches[5]).toBe(1);
    expect(pitches.slice(0, 5).toSorted((a, b) => a - b)).toEqual(pitches.slice(0, 5));
  });
});
