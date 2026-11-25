import { A, B, BARS, D, drum, E, each, G, HELD, horn, pad, SPLASH } from './levelSound';
import { note, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 1 / 3;
const CHORD = BEAT * 8;
const BEATS = BARS / BEAT;

const count = (length: number) => Array.from({ length }, (_, i) => i);

/** A chord rolled over and over, sixteen notes to the bar, smooth and in the middle of the range: water moving. */
const roll = (notes: number[], at: number): Voice[] =>
  each(32, (i) => ({
    wave: 'triangle',
    from: notes[[0, 1, 2, 3, 2, 1][i % 6] ?? 0] ?? D,
    at: at + i * (BEAT / 4),
    length: 0.2,
    gain: i % 4 ? 0.022 : 0.032,
    soft: 1500,
    attack: 0.006,
    curve: 1.7,
  }));

/** A full low note on the first beat of each half bar and a lighter one leading into the next. */
const carry = (from: number, at: number): Voice[] =>
  [0, 3, 4, 7].map((beat) => ({
    wave: 'triangle',
    from: beat % 4 ? from * 1.5 : from,
    at: at + beat * BEAT,
    length: beat % 4 ? 0.3 : 0.8,
    gain: beat % 4 ? 0.06 : 0.11,
    soft: 600,
    attack: 0.008,
    curve: 1.7,
  }));

const drums: Voice[] = [
  ...count(BEATS).flatMap((i) => drum(i * BEAT, 0.17)),
  ...count(BEATS / 2).map(
    (i): Voice => ({
      wave: 'noise',
      from: 2400,
      to: 1300,
      at: i * BEAT * 2 + BEAT,
      length: 0.07,
      gain: 0.05,
      soft: 2600,
      curve: 2.2,
    }),
  ),
  ...each(
    BEATS * 2,
    (i): Voice => ({
      wave: 'noise',
      from: 6000,
      at: i * (BEAT / 2),
      length: 0.02,
      gain: i % 2 ? 0.014 : 0.007,
      soft: 5000,
      curve: 3,
    }),
  ),
];

/** A length of pipe struck: a hollow knock whose note drops a little as it rings, with no shine on it. */
const bonk = (from: number, at: number, gain: number, length = 0.16): Voice[] => [
  { wave: 'sine', from: from * 1.12, to: from, at, length, gain, attack: 0.003, curve: 2.2 },
  {
    wave: 'triangle',
    from: from * 2,
    at,
    length: length * 0.5,
    gain: gain * 0.3,
    soft: 1100,
    attack: 0.003,
    curve: 2.6,
  },
  { wave: 'noise', from: 1800, to: 700, at, length: 0.02, gain: gain * 0.35, soft: 1400, curve: 3 },
];

/** Pipes played like drums: six knocks a bar off the beat, on the chord's root, fifth and octave. */
const pipes = (root: number, at: number): Voice[] =>
  [0, 1.5, 3, 4, 5.5, 7].flatMap((beat, i) =>
    bonk(root * ([1, 1.5, 2, 1, 1.5, 1][i] ?? 1), at + beat * BEAT, i % 3 ? 0.05 : 0.07),
  );

/** A bubble: a very short low note that bends up, at a scattered moment and height. */
const bubble = (i: number, within: number, at = 0, gain = 0.03): Voice => {
  const from = 260 + scatter(i + 20) * 420;
  return {
    wave: 'sine',
    from,
    to: from * 1.6,
    at: at + scatter(i + 31) * within,
    length: 0.05,
    gain: gain * (0.5 + scatter(i + 13) * 0.5),
    attack: 0.004,
    curve: 1.8,
  };
};

/** A valve letting off: a short breath of steam. */
const steam = (at: number, gain: number): Voice => ({
  wave: 'noise',
  from: 7000,
  at,
  length: 0.35,
  gain,
  soft: 4500,
  attack: 0.06,
  curve: 1.6,
});

/** An organ pipe: a plain note with its octave and twelfth, and a little breath in it. */
const flue = (from: number, at: number, length: number, gain: number): Voice[] => [
  { wave: 'sine', from, at, length, gain, attack: 0.06, curve: 1.3 },
  { wave: 'sine', from: from * 2, at, length, gain: gain * 0.35, attack: 0.06, curve: 1.4 },
  { wave: 'sine', from: from * 3, at, length: length * 0.8, gain: gain * 0.14, attack: 0.06, curve: 1.6 },
  { wave: 'noise', from: 7000, at, length: length * 0.6, gain: gain * 0.2, soft: 1800, attack: 0.04, curve: 2 },
];

/** A warm note with a soft start, for a chord that is arrived at. */
const full = (from: number, at: number, length: number, gain: number): Voice[] => [
  { wave: 'triangle', from, at, length, gain, soft: 800, attack: 0.15, curve: 1.5 },
  { wave: 'sine', from, at, length: length * 0.9, gain: gain * 0.5, attack: 0.05, curve: 1.6 },
];

/** A pipe sounds a scale step higher than the one before it, five along the canal. */
export const pipePitch = (pipe: number) => note(Math.max(0, Math.min(4, pipe))) / note(0);

/** A lever thrown: the handle's tick, then the heavy clunk of it seating. */
const lever: Voice[] = [
  { wave: 'noise', from: 3600, to: 2000, length: 0.012, gain: 0.3, soft: 3600, curve: 3 },
  { wave: 'sine', from: 170, to: 80, at: 0.09, length: 0.12, gain: 0.5, curve: 2.2 },
  { wave: 'square', from: 110, at: 0.09, length: 0.07, gain: 0.14, soft: 900, bits: 3, curve: 2 },
  { wave: 'noise', from: 1400, to: 500, at: 0.09, length: 0.05, gain: 0.3, soft: 900, curve: 2.4 },
];

export const CANAL_SOUNDS = {
  ambient: {
    label: 'The canal ambient',
    volume: 0.75,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: BEAT * 0.75, keep: 0.3 },
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.06, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 220, gain: 0.04, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.02, soft: 300, flutter: 3, ...HELD },
      ...drums,
      ...[G / 2, A / 2, B / 2, G / 2, A / 2, D].flatMap((root, i) => pipes(root, i * CHORD)),
      ...each(34, (i) => bubble(i, BARS)),
      ...[2.2, 6.9, 10.4, 14.6].map((at) => steam(at, 0.02)),
      ...[G / 4, A / 4, B / 4, G / 4, A / 4, D / 2].flatMap((root, i) => carry(root, i * CHORD)),
      ...roll([G / 2, B / 2, D, G], 0),
      ...roll([A / 2, E, A, B], CHORD),
      ...roll([B / 2, D, A, B], CHORD * 2),
      ...roll([G / 2, D, G, B], CHORD * 3),
      ...roll([A / 2, E, A, B], CHORD * 4),
      ...roll([D, A, D * 2, E * 2], CHORD * 5),
      ...pad(G / 2, 0, 0.05),
      ...pad(D, 0, 0.04),
      ...pad(A / 2, CHORD, 0.05),
      ...pad(E, CHORD, 0.04),
      ...pad(B / 2, CHORD * 2, 0.05),
      ...pad(D, CHORD * 2, 0.04),
      ...pad(G / 2, CHORD * 3, 0.05),
      ...pad(D, CHORD * 3, 0.04),
      ...pad(A / 2, CHORD * 4, 0.05),
      ...pad(E, CHORD * 4, 0.04),
      ...pad(D / 2, CHORD * 5, 0.05),
      ...pad(A / 2, CHORD * 5, 0.05),
      ...[D, E, G, A, B, A].flatMap((from, i) => flue(from, i * CHORD + 0.15, 2.3, 0.06)),
    ],
  },
  flow: {
    label: 'The canal filling',
    volume: 0.15,
    loop: true,
    seconds: 4,
    rate: 16000,
    fade: 1,
    voices: [
      { wave: 'noise', from: 7000, length: 4, gain: 0.3, soft: 700, attack: 0, curve: 0, flutter: 2.5 },
      { wave: 'noise', from: 7000, length: 4, gain: 0.07, soft: 2600, attack: 0, curve: 0, flutter: 3.75 },
      { wave: 'noise', from: 7000, length: 4, gain: 0.25, soft: 250, attack: 0, curve: 0 },
    ],
  },
  pipe: {
    label: 'A pipe opens',
    volume: 0.4,
    echo: { every: 0.13, keep: 0.3 },
    voices: [
      { wave: 'sine', from: 150, to: 95, length: 0.07, gain: 0.4, curve: 2.4 },
      { wave: 'square', from: 220, length: 0.04, gain: 0.12, soft: 900, bits: 3, curve: 2.4 },
      ...bonk(note(0) / 2, 0, 0.4, 0.4),
      steam(0.03, 0.12),
      { wave: 'noise', from: 2400, to: 700, at: 0.08, length: 0.25, gain: 0.22, soft: 1800, attack: 0.01, curve: 1.8 },
      { wave: 'noise', from: 7000, at: 0.08, length: 1.1, gain: 0.32, soft: 900, attack: 0.08, curve: 1.6 },
      ...[0.35, 0.52, 0.66, 0.84].map(
        (at, i): Voice => ({
          wave: 'sine',
          from: 210 + i * 30,
          to: 330 + i * 40,
          at,
          length: 0.06,
          gain: 0.16 - i * 0.02,
          attack: 0.004,
          curve: 1.8,
        }),
      ),
    ],
  },
  merged: {
    label: 'Merged to main',
    volume: 0.7,
    trim: 0.9,
    echo: { every: 0.16, keep: 0.4, times: 5 },
    voices: [
      ...lever,
      { wave: 'noise', from: 300, to: 3600, at: 0.2, length: 0.8, gain: 0.34, soft: 2200, attack: 0.5, curve: 0.9 },
      { wave: 'noise', from: 7000, at: 0.9, length: 2.6, gain: 0.5, soft: 600, attack: 0.25, curve: 1.3 },
      { wave: 'noise', from: 7000, at: 0.9, length: 2, gain: 0.1, soft: 2400, attack: 0.2, curve: 1.6 },
      ...drum(1, 0.5),
      ...drum(1 + BEAT, 0.3),
      ...drum(1 + BEAT * 2, 0.4),
      ...[D / 2, A / 2, D, A, D * 2].flatMap((from, i) => full(from, 1 + i * 0.03, 2.8, 0.13)),
      ...horn(D, 1, 0.4, 0.13),
      ...horn(A, 1 + BEAT, 0.4, 0.13),
      ...horn(D * 2, 1 + BEAT * 2, 2, 0.13),
      ...bonk(D / 4, 0.09, 0.45, 0.7),
      { wave: 'noise', from: 1800, to: 250, at: 2.9, length: 1.5, gain: 0.3, soft: 700, attack: 0.3, curve: 1.2 },
      { wave: 'sine', from: 95, to: 48, at: 2.9, length: 1.5, gain: 0.26, attack: 0.3, curve: 1.2, flutter: 7 },
      ...[0, 1, 2, 3, 4, 5, 6].map(
        (i): Voice => ({
          wave: 'sine',
          from: 300 - i * 26,
          to: 430 - i * 36,
          at: 3 + i * 0.17,
          length: 0.07,
          gain: 0.18,
          attack: 0.004,
          curve: 1.8,
        }),
      ),
    ],
  },
  splash: SPLASH,
} satisfies Record<string, RunnerSound>;
