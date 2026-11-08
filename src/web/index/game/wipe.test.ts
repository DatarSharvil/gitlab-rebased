import { describe, expect, it } from 'vitest';
import { CARD_FROM, CARD_UNTIL, SWAP_AT } from './run';
import { wipeCover } from './wipe';

describe('wipeCover', () => {
  it('closes the curtain over the first fifth and opens it over the last', () => {
    expect([0, 0.1, 0.2, 0.8, 0.9, 1].map(wipeCover)).toEqual([0, 14, 16, 16, 14, 0]);
  });

  it('covers the screen whole while the card shows and the levels swap', () => {
    expect([CARD_FROM, SWAP_AT, CARD_UNTIL - 0.05].map(wipeCover)).toEqual([16, 16, 16]);
  });
});
