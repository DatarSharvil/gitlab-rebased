import { A, B, BARS, D, drum, E, each, G, HELD, horn, pad, SPLASH } from './levelSound';
import { note, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.4;
const CHORD = BEAT * 8;
const BEATS = BARS / BEAT;

const count = (length: number) => Array.from({ length }, (_, i) => i);

/** A warm low line that leans off the beat: the root, then its fifth and octave between the beats. */
const sway = (from: number, at: number): Voice[] =>
  [
    [0, 1],
    [1.5, 1.5],
    [2, 1],
    [3, 2],
    [3.5, 1.5],
    [4, 1],
    [5.5, 1.5],
    [6, 1],
    [7, 2],
    [7.5, 1.5],
  ].map(([beat = 0, step = 1]) => ({
    wave: 'square',
    from: from * step,
    at: at + beat * BEAT,
    length: 0.3,
    gain: beat % 2 ? 0.05 : 0.075,
    soft: 600,
    bits: 4,
    attack: 0.006,
    curve: 1.8,
  }));

/** A chord answered back between the beats, twice a bar: neighbours calling across the water. */
const answer = (notes: number[], at: number): Voice[] =>
  [1.5, 3.5, 5.5, 7.5].flatMap((beat) =>
    notes.map(
      (from): Voice => ({
        wave: 'pulse',
        from,
        at: at + beat * BEAT,
        length: 0.28,
        gain: 0.022,
        soft: 1100,
        attack: 0.008,
        curve: 1.8,
      }),
    ),
  );

const drums: Voice[] = [
  ...count(BEATS).flatMap((i) => drum(i * BEAT, 0.16)),
  ...[0, 0.012].flatMap((late) =>
    count(BEATS / 2).map(
      (i): Voice => ({
        wave: 'noise',
        from: 2200,
        to: 1400,
        at: i * BEAT * 2 + BEAT + late,
        length: 0.07,
        gain: 0.045,
        bits: 3,
        curve: 2.4,
      }),
    ),
  ),
  ...each(
    BEATS * 4,
    (i): Voice => ({
      wave: 'noise',
      from: 6500,
      at: i * (BEAT / 4),
      length: 0.02,
      gain: i % 4 === 2 ? 0.016 : 0.007,
      bits: 3,
      curve: 3,
    }),
  ),
];

/** A gull a long way off: two falling cries, the second lower, at a scattered moment. */
const gull = (i: number): Voice[] =>
  [0, 0.3].map((later, cry) => ({
    wave: 'sine',
    from: (1450 - cry * 150) * (0.92 + scatter(i + 4) * 0.16),
    to: 1050 - cry * 100,
    at: i * 4 + 0.8 + scatter(i + 9) * 2.2 + later,
    length: 0.22,
    gain: 0.011,
    attack: 0.03,
    curve: 1.4,
  }));

/** A light switch thrown: a sharp tick and the lower clack of it seating. */
const flick = (at: number, gain: number): Voice[] => [
  { wave: 'noise', from: 4200, to: 2600, at, length: 0.008, gain, soft: 4000, curve: 3 },
  { wave: 'noise', from: 1500, to: 700, at: at + 0.022, length: 0.016, gain: gain * 0.8, soft: 1500, curve: 3 },
];

/** A shutter or a door inside: one soft wooden bump with a short low note in it. */
const bump = (from: number, at: number, gain: number): Voice[] => [
  { wave: 'sine', from: 140, to: 90, at, length: 0.06, gain, curve: 2.5 },
  { wave: 'triangle', from, at, length: 0.14, gain: gain * 0.6, soft: 600, attack: 0.004, curve: 2.4 },
];

/** Someone stirring indoors: a short soft breath of air. */
const stir = (at: number, gain: number): Voice => ({
  wave: 'noise',
  from: 7000,
  at,
  length: 0.5,
  gain,
  soft: 500,
  attack: 0.15,
  curve: 1.5,
});

/** A warm low note with a soft start and no bend: a room that now has a light on in it. */
const warm = (from: number, at: number, length: number, gain: number): Voice => ({
  wave: 'triangle',
  from,
  at,
  length,
  gain,
  soft: 700,
  attack: 0.2,
  curve: 1.5,
});

/** A house bumps on one of five scale steps, by where it stands along the village. */
export const housePitch = (house: number) => note(Math.max(0, house) % 5) / note(0);

export const STILT_VILLAGE_SOUNDS = {
  ambient: {
    label: 'Stilt village ambient',
    volume: 0.6,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: BEAT * 0.75, keep: 0.2 },
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.07, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 220, gain: 0.05, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.03, soft: 600, flutter: 0.125, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.008, soft: 2200, flutter: 0.125, ...HELD },
      ...drums,
      ...sway(D / 2, 0),
      ...sway(G / 4, CHORD),
      ...sway(E / 2, CHORD * 2),
      ...sway(A / 4, CHORD * 3),
      ...sway(D / 2, CHORD * 4),
      ...pad(D / 2, 0, 0.05),
      ...pad(A / 2, 0, 0.05),
      ...pad(G / 2, CHORD, 0.05),
      ...pad(B / 2, CHORD, 0.05),
      ...pad(E / 2, CHORD * 2, 0.05),
      ...pad(G / 2, CHORD * 2, 0.05),
      ...pad(A / 2, CHORD * 3, 0.05),
      ...pad(E, CHORD * 3, 0.05),
      ...pad(D / 2, CHORD * 4, 0.05),
      ...pad(A / 2, CHORD * 4, 0.05),
      ...answer([D, E, A], 0),
      ...answer([D, G, B], CHORD),
      ...answer([E, G, B], CHORD * 2),
      ...answer([E, A, B], CHORD * 3),
      ...answer([D, A, B], CHORD * 4),
      ...horn(A, 0.2, 1.2, 0.05),
      ...horn(B, 1.6, 1.2, 0.045),
      ...horn(G, CHORD + 0.2, 1.2, 0.05),
      ...horn(B, CHORD + 1.6, 1.2, 0.045),
      ...horn(G, CHORD * 2 + 0.2, 1.2, 0.05),
      ...horn(B, CHORD * 2 + 1.6, 1.2, 0.045),
      ...horn(A, CHORD * 3 + 0.2, 1.2, 0.05),
      ...horn(B, CHORD * 3 + 1.6, 1.2, 0.045),
      ...horn(A, CHORD * 4 + 0.2, 2.4, 0.05),
      ...[0, 1, 2, 3].flatMap(gull),
    ],
  },
  house: {
    label: 'A house lights',
    volume: 0.6,
    echo: { every: 0.13, keep: 0.3 },
    voices: [
      ...flick(0, 0.5),
      ...bump(note(0) / 2, 0.03, 0.42),
      warm(note(0), 0.04, 0.9, 0.2),
      warm(note(0) / 2, 0.04, 0.9, 0.16),
      ...flick(0.21, 0.28),
      ...flick(0.47, 0.2),
      stir(0.05, 0.18),
    ],
  },
  closest: {
    label: 'The closest teammate',
    volume: 0.6,
    echo: { every: 0.13, keep: 0.3 },
    voices: [
      ...flick(0, 0.5),
      ...bump(note(0) / 2, 0.03, 0.42),
      ...flick(0.2, 0.32),
      ...bump((note(0) / 2) * 1.5, 0.23, 0.32),
      ...flick(0.43, 0.24),
      ...flick(0.62, 0.18),
      stir(0.05, 0.18),
      warm(note(0), 0.05, 1.3, 0.18),
      warm(note(3), 0.25, 1.1, 0.14),
      warm(note(0) / 2, 0.05, 1.3, 0.18),
    ],
  },
  lit: {
    label: 'Village lit',
    volume: 0.65,
    echo: { every: 0.16, keep: 0.38, times: 5 },
    voices: [
      ...count(10).flatMap((i) => [
        ...flick(i * 0.075, 0.22 + i * 0.012),
        ...bump(note(i % 5) * (i < 5 ? 0.5 : 1), i * 0.075 + 0.02, 0.2 + i * 0.012),
      ]),
      { wave: 'noise', from: 400, to: 4200, at: 0.3, length: 0.55, gain: 0.2, soft: 2600, attack: 0.35, curve: 1 },
      ...drum(0.8, 0.42),
      ...[D / 2, A / 2, D, A, D * 2].flatMap((from, i): Voice[] => [
        warm(from, 0.8 + i * 0.03, 2.2, 0.13),
        { wave: 'sine', from, at: 0.8 + i * 0.03, length: 2, gain: 0.06, attack: 0.05, curve: 1.6 },
      ]),
      ...[1.2, 1.212, 1.6, 1.612].map(
        (at): Voice => ({ wave: 'noise', from: 2200, to: 1400, at, length: 0.07, gain: 0.13, bits: 3, curve: 2.4 }),
      ),
      stir(0.8, 0.25),
    ],
  },
  splash: SPLASH,
} satisfies Record<string, RunnerSound>;
