import { describe, expect, it } from 'vitest';
import { COMPLEX_SOUNDS, towerPitch } from './complexSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('The complex level sounds', () => {
  it.each([
    ['ambient', 16],
    ['hum', 4],
  ] as const)('loops %s every %i seconds, its last sample meeting its first', (name, seconds) => {
    const sound = COMPLEX_SOUNDS[name];
    const samples = renderSound(sound, sound.rate);

    expect(samples.length).toBe(seconds * sound.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['tower', 'lit'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(COMPLEX_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('links each tower on one of five scale steps, starting again at the sixth', () => {
    expect(towerPitch(0)).toBe(1);
    expect(towerPitch(5)).toBe(1);
    expect(towerPitch(4)).toBeGreaterThan(towerPitch(3));
    expect(towerPitch(4)).toBeLessThan(2);
  });
});
