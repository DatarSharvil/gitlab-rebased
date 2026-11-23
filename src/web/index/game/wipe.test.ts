import { describe, expect, it } from 'vitest';
import { MK } from './materials';
import { CARD_FROM, CARD_UNTIL, SWAP_AT } from './run';
import { darkTextReads, ruleY, spreadShift, wipeAtmosphere, wipeCover } from './wipe';

const field = (W: number, H: number, rows: (y: number) => [number, number, number]) => {
  const pixels = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pixels.set([...rows(y), 255], (y * W + x) * 4);
  return pixels;
};

describe('darkTextReads', () => {
  it('picks pale text over a dark middle even when the horizon below is bright', () => {
    const beacons = field(40, 40, (y) => (y < 32 ? [0x52, 0x30, 0x76] : [0xf7, 0xb9, 0x51]));
    expect(darkTextReads(beacons, 40, 40)).toBe(false);
  });

  it('picks dark text over a light middle', () => {
    expect(
      darkTextReads(
        field(40, 40, () => [0xed, 0xe6, 0xc8]),
        40,
        40,
      ),
    ).toBe(true);
  });
});

describe('ruleY', () => {
  it('sets the rule below the level card’s block', () => {
    expect(ruleY(300, { top: 120, bottom: 170 })).toBeGreaterThan(170);
  });

  it('centres the block and the rule together when the block is shifted by spreadShift', () => {
    const shift = spreadShift();
    const block = { top: 125 + shift, bottom: 175 + shift };
    expect(Math.abs((block.top + ruleY(300, block) + MK) / 2 - 150)).toBeLessThanOrEqual(1);
  });
});

describe('wipeCover', () => {
  it('closes the curtain over the first fifth and opens it over the last', () => {
    expect([0, 0.1, 0.2, 0.8, 0.9, 1].map(wipeCover)).toEqual([0, 14, 16, 16, 14, 0]);
  });

  it('covers the screen whole while the card shows and the levels swap', () => {
    expect([CARD_FROM, SWAP_AT, CARD_UNTIL - 0.05].map(wipeCover)).toEqual([16, 16, 16]);
  });
});

describe('wipeAtmosphere', () => {
  it('fades the level’s atmosphere out as the curtain closes and back in as it opens', () => {
    expect([0, 0.5, 1].map(wipeAtmosphere)).toEqual([1, 0, 1]);
    expect(wipeAtmosphere(0.25)).toBeCloseTo(0.125);
    expect(wipeAtmosphere(0.75)).toBeCloseTo(0.125);
  });
});
