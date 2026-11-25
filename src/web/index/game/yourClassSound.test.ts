import { describe, expect, it } from 'vitest';
import { renderSound, soundSeconds } from './runnerSound';
import { YOUR_CLASS_SOUNDS } from './yourClassSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Your class level sounds', () => {
  it.each([
    ['ambient', 14.4],
    ['assembly', 4.8],
  ] as const)('loops %s every %f seconds, its last sample meeting its first', (name, seconds) => {
    const sound = YOUR_CLASS_SOUNDS[name];
    const rate = 'rate' in sound ? sound.rate : 44100;
    const samples = renderSound(sound, rate);

    expect(samples.length).toBe(Math.ceil(seconds * rate - 1e-6));
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['reveal', 'named', 'gate', 'beam'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(YOUR_CLASS_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('gives the reveal the longest sound in the level, by seconds', () => {
    const others = (['named', 'gate', 'beam'] as const).map((name) => soundSeconds(YOUR_CLASS_SOUNDS[name]));

    expect(soundSeconds(YOUR_CLASS_SOUNDS.reveal)).toBeGreaterThan(Math.max(...others) + 1);
  });

  it('keeps the printer on the beat of the music: one grid, and three printed layers to a pass of the track', () => {
    const { ambient, assembly } = YOUR_CLASS_SOUNDS;

    expect(assembly.grid).toBe(ambient.grid);
    expect(ambient.seconds / assembly.seconds).toBeCloseTo(3);
  });
});
