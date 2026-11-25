import { describe, expect, it } from 'vitest';
import { FIRST_COMMIT_SOUNDS } from './firstCommitSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the First commit level sounds', () => {
  it('loops its ambient track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = FIRST_COMMIT_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it('traces the first signal audibly, without clipping, and ends in silence', () => {
    const samples = renderSound(FIRST_COMMIT_SOUNDS.traced, 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });
});
