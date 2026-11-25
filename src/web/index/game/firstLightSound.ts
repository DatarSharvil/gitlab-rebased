import { A, B, BARS, bass, D, E, each, far, G, HELD, pad, pulse, walk } from './levelSound';
import { note, particles, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.5;
const PHRASES = 9;

/** A bird's phrase: two or three quick notes that each bend up or down, at a scattered moment and height. */
const birdsong = (phrase: number): Voice[] =>
  each(2 + Math.floor(scatter(phrase + 50) * 2), (i) => {
    const from = 2400 + scatter(phrase * 3 + i) * 1600;
    return {
      wave: 'sine',
      from,
      to: from * (scatter(phrase * 5 + i) > 0.5 ? 1.3 : 0.78),
      at: (phrase * BARS) / PHRASES + scatter(phrase + 9) + i * 0.1,
      length: 0.07,
      gain: 0.016,
      attack: 0.008,
      curve: 1.5,
    };
  });

const tick: Voice[] = [
  { wave: 'triangle', from: 600, length: 0.03, gain: 0.6, soft: 2000, attack: 0.002, curve: 3 },
  { wave: 'noise', from: 3000, to: 1500, length: 0.012, gain: 0.35, soft: 3000, curve: 3 },
];

/** A lit hour sounds one scale step above the lit hour before it. */
export const hourPitch = (lit: number) => note(Math.max(0, lit)) / note(0);

export const FIRST_LIGHT_SOUNDS = {
  ambient: {
    label: 'First light ambient',
    volume: 0.9,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.07, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 220, gain: 0.04, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.03, soft: 900, flutter: 0.125, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.03, soft: 420, flutter: 0.1875, ...HELD },
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(birdsong),
      ...pulse(BEAT),
      ...bass(G / 4, 0),
      ...bass(A / 4, 4),
      ...bass(D / 2, 8),
      ...bass(D / 2, 12),
      ...pad(G / 2, 0, 0.06),
      ...pad(B / 2, 0, 0.05),
      ...pad(D, 0, 0.03),
      ...pad(A / 2, 4, 0.06),
      ...pad(E, 4, 0.05),
      ...pad(A, 4, 0.03),
      ...pad(D, 8, 0.06),
      ...pad(A, 8, 0.05),
      ...pad(E * 2, 8, 0.03),
      ...pad(D, 12, 0.06),
      ...pad(A, 12, 0.05),
      ...pad(B, 12, 0.03),
      ...pad(D * 2, 12, 0.025),
      ...walk([G / 2, D, G, B, D, G, B, D * 2, G / 2, D, G, B, D * 2, B, G, D], 0, BEAT / 2),
      ...walk([A / 2, E, A, B, E, A, B, E * 2, A / 2, E, A, B, E * 2, B, A, E], 4, BEAT / 2),
      ...walk([D, A, D * 2, E * 2, A, D * 2, E * 2, A * 2, D, A, D * 2, E * 2, A * 2, E * 2, D * 2, A], 8, BEAT / 2),
      ...walk([D, A, B, D * 2, A, B, D * 2, E * 2, D, A, B, D * 2, E * 2, A * 2, E * 2, D * 2], 12, BEAT / 2),
      ...each(8, (i) => far(note(5 + i), i * 2, 0.032)),
    ],
  },
  tick: {
    label: 'An hour passes',
    volume: 0.3,
    voices: tick,
  },
  hour: {
    label: 'A busy hour lights',
    volume: 0.4,
    echo: { every: 0.12, keep: 0.3 },
    voices: [
      ...tick,
      { wave: 'sine', from: note(0), length: 0.5, gain: 0.3, attack: 0.015, curve: 2 },
      { wave: 'sine', from: note(5), length: 0.3, gain: 0.1, attack: 0.015, curve: 2 },
      { wave: 'triangle', from: note(0) / 2, length: 0.4, gain: 0.15, soft: 600, attack: 0.015, curve: 2 },
    ],
  },
  read: {
    label: 'The clock is read',
    volume: 0.5,
    echo: { every: 0.12, keep: 0.3 },
    voices: [
      { wave: 'noise', from: 500, to: 5000, length: 0.6, gain: 0.24, soft: 3000, attack: 0.4, curve: 1 },
      ...[D, A, D * 2, E * 2].map(
        (from, i): Voice => ({ wave: 'sine', from, at: i * 0.05, length: 2.7, gain: 0.14, attack: 0.25, curve: 1.5 }),
      ),
      { wave: 'triangle', from: D / 2, length: 2.8, gain: 0.14, soft: 600, attack: 0.4, curve: 1.5 },
      { wave: 'triangle', from: A / 2, length: 2.8, gain: 0.1, soft: 600, attack: 0.4, curve: 1.5 },
      ...particles(18, 2000, 5000, 1.6, 1.3, 0.08, 0.2),
    ],
  },
} satisfies Record<string, RunnerSound>;
