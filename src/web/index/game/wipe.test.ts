import { describe, expect, it } from 'vitest';
import { CARD_FROM, CARD_UNTIL, SWAP_AT } from './run';
import { wipeAtmosphere, wipeCover } from './wipe';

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
