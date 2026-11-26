import { describe, expect, it } from 'vitest';
import { BEACONS_SOUNDS, beaconPitch } from './beaconsSound';
import { soundSeconds } from './runnerSound';

describe('the Beacons level sounds', () => {
  it('loops its ambient track every thirty-two beats at 130 a minute', () => {
    expect(BEACONS_SOUNDS.ambient.seconds).toBeCloseTo((32 * 60) / 130, 3);
  });

  it('calls each beacon a scale step above the last, and starts again after two octaves', () => {
    expect(beaconPitch(0)).toBe(1);
    expect(beaconPitch(1)).toBeGreaterThan(1);
    expect(beaconPitch(9)).toBeGreaterThan(beaconPitch(8));
    expect(beaconPitch(10)).toBe(1);
    expect(beaconPitch(9)).toBeLessThanOrEqual(4);
  });

  it('lights the greatest beacon for longer than any other', () => {
    expect(soundSeconds(BEACONS_SOUNDS.greatBeacon)).toBeGreaterThan(soundSeconds(BEACONS_SOUNDS.beacon) + 1);
  });
});
