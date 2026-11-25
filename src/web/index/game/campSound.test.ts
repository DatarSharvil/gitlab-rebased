import { describe, expect, it } from 'vitest';
import { blockPitch, CAMP_SOUNDS } from './campSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Camp level sounds', () => {
  it('loops its ambient track every thirty-two beats at 130 a minute, its last sample meeting its first', () => {
    const { ambient } = CAMP_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(Math.round(((32 * 60) / 130) * ambient.rate));
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['fire', 'block', 'made'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(CAMP_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('raises the blocks through eight scale steps as the light spreads, however many there are', () => {
    expect(blockPitch(0, 40)).toBe(1);
    expect(blockPitch(39, 40)).toBe(blockPitch(7, 8));
    expect(blockPitch(20, 40)).toBeGreaterThan(blockPitch(10, 40));
    expect(blockPitch(0, 0)).toBe(1);
  });
});
