import { describe, expect, it } from 'vitest';
import { soundSeconds } from '../runnerSound';
import { CARD_MOTION } from './cardMotion';
import { END_SOUNDS } from './endSound';

describe('the sounds of the end screen', () => {
  it('lands the card’s chord as its emblem finishes building', () => {
    const built = (CARD_MOTION.buildAfter + CARD_MOTION.build) / 1000;
    const chord = Math.min(
      ...END_SOUNDS.card.voices.filter((voice) => voice.wave === 'triangle').map((voice) => voice.at ?? 0),
    );

    expect(chord).toBeGreaterThan(built - 0.2);
    expect(chord).toBeLessThan(built + 0.2);
    expect(soundSeconds(END_SOUNDS.card)).toBeGreaterThan(built);
  });
});
