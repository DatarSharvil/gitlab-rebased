import { describe, expect, it } from 'vitest';
import { CARD_SOUNDS } from './cardSound';
import { CARD_FROM, CARD_UNTIL, wipeSeconds } from './run';
import { soundSeconds } from './runnerSound';

describe('the sounds between levels', () => {
  it('fits the wipe closing before the card shows, and the card’s sound inside the time the card is up', () => {
    const wipe = wipeSeconds({ still: false });

    expect(soundSeconds(CARD_SOUNDS.wipeIn)).toBeLessThanOrEqual(wipe * CARD_FROM);
    expect(soundSeconds(CARD_SOUNDS.card)).toBeLessThan(wipe * (CARD_UNTIL - CARD_FROM));
    expect(soundSeconds(CARD_SOUNDS.wipeOut)).toBeLessThanOrEqual(wipe * (1 - CARD_UNTIL) + 0.01);
  });
});
