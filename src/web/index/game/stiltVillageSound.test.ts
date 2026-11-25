import { describe, expect, it } from 'vitest';
import { renderSound } from './runnerSound';
import { housePitch, STILT_VILLAGE_SOUNDS } from './stiltVillageSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Stilt village level sounds', () => {
  it('loops its ambient track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = STILT_VILLAGE_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['house', 'closest', 'lit'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(STILT_VILLAGE_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('greets from each house on one of five scale steps, starting again at the sixth house', () => {
    expect(housePitch(0)).toBe(1);
    expect(housePitch(5)).toBe(1);
    expect(housePitch(4)).toBeGreaterThan(housePitch(3));
    expect(housePitch(4)).toBeLessThan(2);
  });
});
