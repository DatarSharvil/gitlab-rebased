import { describe, expect, it } from 'vitest';
import { DUO_BAY_SOUNDS, letterPitch } from './duoBaySound';
import { renderSound, soundSeconds } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Duo bay level sounds', () => {
  it('loops its ambient track every sixteen seconds, its last sample meeting its first', () => {
    const { ambient } = DUO_BAY_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(16 * ambient.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['letter', 'construct', 'chorus'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(DUO_BAY_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('rings a letter on in the hall for half a second after its note', () => {
    expect(soundSeconds(DUO_BAY_SOUNDS.letter)).toBeCloseTo(0.12 + 9 * 0.06);
  });

  it('pitches a letter by the number its five bits count to, five steps round, inside one octave', () => {
    expect(letterPitch('00000')).toBe(1);
    expect(letterPitch('00101')).toBe(1);
    expect(letterPitch('00100')).toBeLessThan(2);
    expect(letterPitch('00001')).toBeGreaterThan(1);
    expect(letterPitch('00111')).toBeGreaterThan(letterPitch('00110'));
  });
});
