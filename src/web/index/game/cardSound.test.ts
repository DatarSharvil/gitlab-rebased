import { describe, expect, it } from 'vitest';
import { CARD_SOUNDS, cardPitch } from './cardSound';
import { CARD_FROM, CARD_UNTIL, wipeSeconds } from './run';
import { renderSound, soundSeconds } from './runnerSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the sounds between levels', () => {
  it.each(['wipeIn', 'card', 'wipeOut'] as const)('%s is audible, never clips and ends in silence', (name) => {
    const samples = renderSound(CARD_SOUNDS[name], 44100);

    expect(peakOf(samples)).toBeGreaterThan(0.3);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
  });

  it('fits the wipe closing before the card shows, and the card’s sound inside the time the card is up', () => {
    const wipe = wipeSeconds({ still: false });

    expect(soundSeconds(CARD_SOUNDS.wipeIn)).toBeLessThanOrEqual(wipe * CARD_FROM);
    expect(soundSeconds(CARD_SOUNDS.card)).toBeLessThan(wipe * (CARD_UNTIL - CARD_FROM));
    expect(soundSeconds(CARD_SOUNDS.wipeOut)).toBeLessThanOrEqual(wipe * (1 - CARD_UNTIL) + 0.01);
  });

  it('raises the card through eight scale steps from the first level to the last, however many there are', () => {
    expect(cardPitch(0, 14)).toBe(1);
    expect(cardPitch(13, 14)).toBe(cardPitch(10, 11));
    expect(cardPitch(7, 14)).toBeGreaterThan(cardPitch(3, 14));
    expect(cardPitch(13, 14)).toBeLessThan(3);
  });
});
