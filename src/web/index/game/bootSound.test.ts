import { describe, expect, it } from 'vitest';
import { BOOT_SOUNDS } from './bootSound';
import { SPLASH } from './levelSound';
import { renderSound } from './runnerSound';

const RATE = 44100;

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Boot level sounds', () => {
  it('loops its ambient track every sixteen seconds with no step at the seam', () => {
    const samples = renderSound(BOOT_SOUNDS.ambient, BOOT_SOUNDS.ambient.rate);
    const seam = Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 0));
    const steepest = samples.reduce(
      (most, sample, i) => Math.max(most, Math.abs(sample - (samples[i - 1] ?? sample))),
      0,
    );

    expect(samples.length).toBe(16 * BOOT_SOUNDS.ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(seam).toBeLessThanOrEqual(steepest);
  });

  it.each([
    ['the terminal booting', BOOT_SOUNDS.terminal],
    ['the splash every level with water shares', SPLASH],
  ])('%s is audible, never clips and ends in silence', (_name, sound) => {
    const samples = renderSound(sound, RATE);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });
});
