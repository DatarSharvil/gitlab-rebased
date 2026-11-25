import { describe, expect, it } from 'vitest';
import { BEACONS_SOUNDS, beaconPitch } from './beaconsSound';
import { renderSound, soundSeconds } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the Beacons level sounds', () => {
  it('loops its ambient track every thirty-two beats at 130 a minute, its last sample meeting its first', () => {
    const { ambient } = BEACONS_SOUNDS;
    const samples = renderSound(ambient, ambient.rate);

    expect(samples.length).toBe(Math.round(((32 * 60) / 130) * ambient.rate));
    expect(peakOf(samples)).toBeGreaterThan(0.2);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['beacon', 'greatBeacon', 'lit'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(BEACONS_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('calls each beacon a scale step above the last, and starts again after two octaves', () => {
    expect(beaconPitch(0)).toBe(1);
    expect(beaconPitch(1)).toBeGreaterThan(1);
    expect(beaconPitch(9)).toBeGreaterThan(beaconPitch(8));
    expect(beaconPitch(10)).toBe(1);
    expect(beaconPitch(9)).toBeLessThanOrEqual(4);
  });

  it('burns in a four second loop, its last sample meeting its first', () => {
    const samples = renderSound(BEACONS_SOUNDS.flames, 44100);

    expect(samples.length).toBe(4 * 44100);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it('lights the greatest beacon for longer than any other', () => {
    expect(soundSeconds(BEACONS_SOUNDS.greatBeacon)).toBeGreaterThan(soundSeconds(BEACONS_SOUNDS.beacon) + 1);
  });
});
