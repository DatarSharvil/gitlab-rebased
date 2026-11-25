import { describe, expect, it } from 'vitest';
import { budPitch, GLOW_WATER_SOUNDS } from './glowWaterSound';
import { renderSound } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Glow water level sounds', () => {
  it('loops its ambient track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = GLOW_WATER_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['bud', 'lit'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(GLOW_WATER_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('gives a bud the same pitch every time, somewhere in the eight steps above the home note', () => {
    const pitches = Array.from({ length: 60 }, (_, bud) => budPitch(bud));

    expect(pitches).toEqual(Array.from({ length: 60 }, (_, bud) => budPitch(bud)));
    expect(Math.min(...pitches)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...pitches)).toBeLessThan(3);
    expect(new Set(pitches).size).toBeGreaterThan(4);
  });
});
