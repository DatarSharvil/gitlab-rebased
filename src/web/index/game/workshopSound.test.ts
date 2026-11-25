import { describe, expect, it } from 'vitest';
import { renderSound, soundSeconds } from './runnerSound';
import { rarityPitch, reactorOf, WORKSHOP_SOUNDS } from './workshopSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('The workshop level sounds', () => {
  it.each([
    ['ambient', 16],
    ['hum', 4],
  ] as const)('loops %s every %i seconds, its last sample meeting its first', (name, seconds) => {
    const sound = WORKSHOP_SOUNDS[name];
    const samples = renderSound(sound, sound.rate);

    expect(samples.length).toBe(seconds * sound.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['reactor', 'rare', 'legendary', 'charging', 'charge', 'named'] as const)(
    '%s is audible, never clips and ends in silence',
    (name) => {
      const samples = renderSound(WORKSHOP_SOUNDS[name], 44100);

      expect(peakOf(samples)).toBeGreaterThan(0.3);
      expect(peakOf(samples)).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
    },
  );

  it('gives the top rung of rarity its own sound, the two under it the middle one, and the rest the plain one', () => {
    const { reactor, rare, legendary } = WORKSHOP_SOUNDS;

    expect([null, 0, 1, 2, 3, 4].map((rarity) => reactorOf(rarity, 5))).toEqual([
      reactor,
      reactor,
      reactor,
      rare,
      rare,
      legendary,
    ]);
  });

  it('raises a reactor a scale step for each rung of rarity', () => {
    expect(rarityPitch(null)).toBe(1);
    expect(rarityPitch(0)).toBe(1);
    expect([0, 1, 2, 3, 4].map(rarityPitch)).toEqual([0, 1, 2, 3, 4].map(rarityPitch).toSorted((a, b) => a - b));
    expect(rarityPitch(4)).toBeLessThan(2);
  });

  it('charges for as long as the highest contributor level takes, and pays off longer than it charged', () => {
    expect(soundSeconds(WORKSHOP_SOUNDS.charging)).toBeGreaterThan(5 / 2.4);
    expect(soundSeconds(WORKSHOP_SOUNDS.named)).toBeGreaterThan(soundSeconds(WORKSHOP_SOUNDS.charging));
  });
});
