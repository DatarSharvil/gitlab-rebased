import { describe, expect, it } from 'vitest';
import { soundSeconds } from './runnerSound';
import { rarityPitch, reactorOf, WORKSHOP_SOUNDS } from './workshopSound';

describe('The workshop level sounds', () => {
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
