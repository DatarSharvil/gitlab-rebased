import { A, B, BARS, D, E, G, HELD, pad, synth } from '../levelSound';
import { note, particles, type RunnerSound, type Voice } from '../runnerSound';

/** Synth strings holding a chord, slow to arrive, with the top left open. */
const strings = (notes: number[], at: number, length: number, gain: number): Voice[] =>
  notes.flatMap((from) => synth(from, at, length + 0.8, gain, 2000, 1.6));

/** The same chord two octaves up and very quiet: the air above it. */
const air = (notes: number[], at: number, length: number): Voice[] =>
  notes.flatMap((from) => synth(from * 2, at, length + 0.8, 0.005, 3200, 2.2));

/** One long note of the run's tune, with a quiet copy an octave up. */
const line = (from: number, at: number, length: number, gain = 0.032): Voice[] => [
  ...synth(from, at, length, gain, 2400, 0.3),
  ...synth(from * 2, at, length, gain * 0.25, 3200, 0.6),
];

const tick = (at: number, gain: number, from = 3200): Voice => ({
  wave: 'noise',
  from,
  to: from * 0.6,
  at,
  length: 0.012,
  gain,
  soft: 3400,
  curve: 3,
});

/** A warm note with a soft start, for a chord that is arrived at. */
const full = (from: number, at: number, length: number, gain: number): Voice[] => [
  { wave: 'triangle', from, at, length, gain, soft: 900, attack: 0.15, curve: 1.4 },
  { wave: 'sine', from, at, length: length * 0.9, gain: gain * 0.5, attack: 0.05, curve: 1.5 },
];

const COUNT_FROM = 0.83;
const COUNT_EACH = 0.06;

/** The figures counting up: a tick for each tile as it starts, quickening ticks while they run, and a soft close. */
const tally: Voice[] = [
  ...Array.from({ length: 9 }, (_, i) => tick(COUNT_FROM + i * COUNT_EACH, 0.16, 2600 + i * 180)),
  ...Array.from({ length: 22 }, (_, i) => tick(COUNT_FROM + 0.1 + 1.0 * (i / 22) ** 0.8, 0.07, 3600)),
  ...full(D, COUNT_FROM + 1.15, 0.9, 0.14),
  ...full(A, COUNT_FROM + 1.15, 0.9, 0.1),
];

export const END_SOUNDS = {
  track: {
    label: 'What a year',
    volume: 0.6,
    trim: 2,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 2.5,
    echo: { every: 0.375, keep: 0.34 },
    voices: [
      { wave: 'sine', from: 73.4375, gain: 0.055, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 146.875, gain: 0.03, flutter: 0.0625, ...HELD },
      ...pad(D / 2, 0, 0.03),
      ...pad(G / 2, 4, 0.03),
      ...pad(A / 2, 8, 0.03),
      ...pad(D / 2, 12, 0.03),
      ...strings([D / 4, D / 2, A / 2, D, A], 0, 4, 0.012),
      ...strings([G / 4, D / 2, G / 2, B / 2, D], 4, 4, 0.012),
      ...strings([A / 4, E / 2, A / 2, E, A], 8, 4, 0.012),
      ...strings([D / 4, D / 2, A / 2, D, A, D * 2], 12, 4, 0.013),
      ...air([D, A], 0, 4),
      ...air([D, G], 4, 4),
      ...air([E, A], 8, 4),
      ...air([D, A], 12, 4),
      ...line(D, 0.6, 1.2),
      ...line(E, 1.8, 1.2),
      ...line(A, 3, 2.6),
      ...line(B, 6, 1.8),
      ...line(A, 8.4, 1.4),
      ...line(B, 10, 1.4),
      ...line(D * 2, 11.8, 3.6, 0.036),
    ],
  },
  arrival: {
    label: 'The card arrives',
    volume: 0.5,
    echo: { every: 0.16, keep: 0.4, times: 5 },
    voices: [
      { wave: 'noise', from: 5000, to: 500, length: 0.9, gain: 0.26, soft: 3000, attack: 0.02, curve: 1.3 },
      { wave: 'sine', from: 120, to: 60, length: 0.4, gain: 0.4, curve: 1.8 },
      ...[D / 2, A / 2, D, A].flatMap((from, i) => full(from, 0.1 + i * 0.05, 2.4, 0.12)),
    ],
  },
  tally: {
    label: 'The figures count up',
    volume: 0.45,
    trim: 2.6,
    voices: tally,
  },
  card: {
    label: 'The card shimmers in',
    volume: 0.5,
    echo: { every: 0.14, keep: 0.38, times: 5 },
    voices: [
      { wave: 'noise', from: 800, to: 6500, length: 1.1, gain: 0.26, soft: 4200, attack: 0.5, curve: 1 },
      ...particles(46, 900, 4600, 2.6, 0.75, 0.05, 0.6),
      ...[D / 2, A / 2, D, A, D * 2].flatMap((from, i) => full(from, 3.15 + i * 0.03, 2.2, 0.11)),
      { wave: 'sine', from: 130, to: 62, at: 3.15, length: 0.3, gain: 0.34, curve: 1.8 },
    ],
  },
  look: {
    label: 'Another class is shown',
    volume: 0.4,
    trim: 2.4,
    echo: { every: 0.12, keep: 0.3 },
    voices: [
      { wave: 'noise', from: 1200, to: 5200, length: 0.4, gain: 0.3, soft: 3600, attack: 0.2, curve: 1 },
      ...full(D, 0.3, 0.8, 0.14),
      ...full(A, 0.3, 0.8, 0.1),
    ],
  },
  picked: {
    label: 'A figure goes on the card',
    volume: 0.4,
    trim: 2.4,
    voices: [tick(0, 0.4), ...full(note(0), 0.01, 0.35, 0.3), ...full(note(3), 0.07, 0.35, 0.22)],
  },
  dropped: {
    label: 'A figure comes off the card',
    volume: 0.4,
    trim: 3,
    voices: [tick(0, 0.4), ...full(note(3), 0.01, 0.2, 0.26), ...full(note(0), 0.07, 0.35, 0.26)],
  },
  opened: {
    label: 'The classes open',
    volume: 0.4,
    voices: [
      { wave: 'noise', from: 900, to: 3600, length: 0.22, gain: 0.5, soft: 2800, attack: 0.08, curve: 1.2 },
      { wave: 'sine', from: 180, to: 240, length: 0.2, gain: 0.3, attack: 0.02, curve: 1.6 },
    ],
  },
  shut: {
    label: 'The classes close',
    volume: 0.3,
    voices: [
      { wave: 'noise', from: 3600, to: 900, length: 0.22, gain: 0.5, soft: 2800, attack: 0.02, curve: 1.4 },
      { wave: 'sine', from: 240, to: 180, length: 0.2, gain: 0.3, attack: 0.02, curve: 1.6 },
    ],
  },
  shared: {
    label: 'The card is shared',
    volume: 0.5,
    trim: 2.2,
    echo: { every: 0.14, keep: 0.35, times: 4 },
    voices: [
      ...synth(D, 0, 0.14, 0.09, 2600, 0.004),
      ...synth(A, 0.11, 0.14, 0.09, 2600, 0.004),
      ...synth(D * 2, 0.22, 0.9, 0.1, 2600, 0.004),
      { wave: 'noise', from: 600, to: 5200, length: 0.4, gain: 0.2, soft: 3200, attack: 0.25, curve: 1 },
    ],
  },
  collapse: {
    label: 'Back to the start',
    volume: 0.5,
    voices: [
      { wave: 'noise', from: 6000, to: 300, length: 0.9, gain: 0.4, soft: 3600, attack: 0.05, curve: 1.2 },
      { wave: 'sine', from: 240, to: 50, length: 0.9, gain: 0.3, attack: 0.05, curve: 1.2 },
    ],
  },
} satisfies Record<string, RunnerSound>;
