import { describe, expect, it } from 'vitest';
import { CANAL_SOUNDS, pipePitch } from './canalSound';
import { renderSound, soundSeconds } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('The canal level sounds', () => {
  it.each([
    ['ambient', 16],
    ['flow', 4],
  ] as const)('loops %s every %i seconds, its last sample meeting its first', (name, seconds) => {
    const sound = CANAL_SOUNDS[name];
    const samples = renderSound(sound, sound.rate);

    expect(samples.length).toBe(seconds * sound.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['pipe', 'merged'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(CANAL_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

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
