import { describe, expect, it } from 'vitest';
import { buildAt, CARD_MOTION, cardMoves, frameDue } from './cardMotion';

describe('the card’s motion', () => {
  it('starts the build 600 ms into the shimmer and finishes it 2.6 s later', () => {
    expect(buildAt(0)).toBeLessThan(0);
    expect(buildAt(CARD_MOTION.buildAfter)).toBe(0);
    expect(buildAt(CARD_MOTION.buildAfter + CARD_MOTION.build)).toBe(1);
    expect(buildAt(CARD_MOTION.buildAfter + CARD_MOTION.build * 1.03)).toBeUndefined();
  });

  it('draws a live frame every 80 ms, and none while the tab is hidden or the card is off screen', () => {
    const state = { now: 1000, last: 920, hidden: false, onScreen: true };
    expect(frameDue(state)).toBe(true);
    expect(frameDue({ ...state, last: 950 })).toBe(false);
    expect(frameDue({ ...state, hidden: true })).toBe(false);
    expect(frameDue({ ...state, onScreen: false })).toBe(false);
    expect(frameDue({ ...state, last: 920, every: CARD_MOTION.thumbFrame })).toBe(false);
  });

  it('keeps the card still with reduced motion, and where the year reads as no archetype', () => {
    expect(cardMoves({ reduced: false, archetype: 'mentor' })).toBe(true);
    expect(cardMoves({ reduced: true, archetype: 'mentor' })).toBe(false);
    expect(cardMoves({ reduced: false, archetype: null })).toBe(false);
  });
});
