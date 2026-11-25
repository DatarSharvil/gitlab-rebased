import { describe, expect, it } from 'vitest';
import { renderSound, soundSeconds } from '../runnerSound';
import { CARD_MOTION } from './cardMotion';
import { END_SOUNDS } from './endSound';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

describe('the sounds of the end screen', () => {
  it('loops its track every sixteen seconds, its last sample meeting its first', () => {
    const { track } = END_SOUNDS;
    const samples = renderSound(track, track.rate);

    expect(samples.length).toBe(16 * track.rate);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['arrival', 'tally', 'card', 'look', 'picked', 'dropped', 'opened', 'shut', 'shared', 'collapse'] as const)(
    '%s is audible, never clips and ends in silence',
    (name) => {
      const samples = renderSound(END_SOUNDS[name], 44100);

      expect(peakOf(samples)).toBeGreaterThan(0.3);
      expect(peakOf(samples)).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
    },
  );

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
