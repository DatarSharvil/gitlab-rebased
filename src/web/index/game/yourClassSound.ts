import { A, B, D, drum, E, each, G, horn, spoken, synth } from './levelSound';
import { particles, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.3;
const LOOP = BEAT * 48;
const HALF = BEAT / 2;
const CHORD = BEAT * 8;

const count = (length: number) => Array.from({ length }, (_, i) => i);

/** Synth strings holding a chord: every note swells in slowly and is held for the whole of its section. */
const strings = (notes: number[], at: number, length: number, gain: number): Voice[] =>
  notes.flatMap((from) => synth(from, at, length + 0.6, gain, 1900, 1.3));

/** The same chord two octaves up and very quiet, slower still to arrive: the air above the strings. */
const air = (notes: number[], at: number, length: number, gain: number): Voice[] =>
  notes.flatMap((from) => synth(from * 2, at, length + 0.8, gain, 3200, 2));

/** The pulse that never changes: one note, six to the second, the fifth and octave on the notes between. */
const pulse = (root: number, at: number, beats: number, soft: number, gain: number): Voice[] =>
  each(beats * 2, (i) => ({
    wave: 'square',
    from: root * ([1, 1, 1.5, 1, 2, 1, 1.5, 1][i % 8] ?? 1),
    at: at + i * (BEAT / 2),
    length: 0.13,
    gain: i % 4 ? gain : gain * 1.3,
    soft,
    attack: 0.004,
    curve: 1.3,
  }));

/** A low note under a whole section, steady from its start to its end. */
const ground = (from: number, at: number, length: number, gain: number): Voice => ({
  wave: 'sine',
  from,
  at,
  length,
  gain,
  attack: 0.05,
  curve: 0.4,
});

/** One long note of the line over the top, on a brighter synth with a slow start. */
const line = (from: number, at: number, length: number, gain: number): Voice[] => [
  ...synth(from, at, length, gain, 2400, 0.35),
  ...synth(from * 2, at, length, gain * 0.3, 3200, 0.6),
];

/** A great drum a long way back in a hall: a low note that falls, and the room after it. */
const timpani = (at: number, gain: number): Voice[] => [
  ...drum(at, gain),
  { wave: 'sine', from: 73, to: 55, at, length: 0.9, gain: gain * 0.6, curve: 1.6 },
  { wave: 'noise', from: 600, to: 200, at, length: 0.5, gain: gain * 0.25, soft: 300, curve: 1.6 },
];

const SECTION = CHORD * 2;

/** A warm note with a soft start, for a chord that is arrived at. */
const full = (from: number, at: number, length: number, gain: number): Voice[] => [
  { wave: 'triangle', from, at, length, gain, soft: 800, attack: 0.12, curve: 1.4 },
  { wave: 'sine', from, at, length: length * 0.9, gain: gain * 0.5, attack: 0.05, curve: 1.5 },
];

const RAMP = 0.03;

/** One axis making one move, on the music's synth: the whine climbs as it speeds up, holds, and falls as it stops. */
const axis = (pitch: number, at: number, cruise: number, gain: number): Voice[] =>
  (['triangle', 'square', 'pulse'] as const).flatMap((wave): Voice[] => {
    const level = wave === 'triangle' ? gain : gain * 0.3;
    const soft = wave === 'triangle' ? undefined : 1900;
    const from = wave === 'pulse' ? pitch * 1.007 : pitch;
    return [
      { wave, from: from * 0.5, to: from, at, length: RAMP, gain: level, soft, attack: 0.004, curve: 0 },
      { wave, from, at: at + RAMP, length: cruise, gain: level, soft, attack: 0.001, curve: 0 },
      { wave, from, to: from * 0.5, at: at + RAMP + cruise, length: RAMP, gain: level, soft, attack: 0.001 },
    ];
  });

/** The head making one move on a count of the pulse: its two axes at once, the second a fifth or an octave under. */
const head = (pitch: number, count: number, cruise: number, under = 0.5): Voice[] => [
  ...axis(pitch, count * HALF, cruise, 0.07),
  ...axis(pitch * under, count * HALF, cruise, 0.035),
];

const tick = (count: number): Voice => ({
  wave: 'noise',
  from: 4000,
  to: 2500,
  at: count * HALF - 0.01,
  length: 0.006,
  gain: 0.05,
  curve: 3,
});

const OUTLINE = [D, A, D, A, G, B];
const CURVE = [E, G, A, B, A, G];

/** A layer printed in time with the music: six moves of outline, twelve passes of infill, a travel, a curve. */
const layer: Voice[] = [
  ...OUTLINE.flatMap((pitch, i) => head(pitch, i * 2, 0.2, i % 2 ? 2 / 3 : 0.5)),
  tick(12),
  ...count(12).flatMap((i) => head(D * 2, 12 + i, 0.07, i % 2 ? 0.75 : 0.5)),
  tick(24),
  ...head(A * 2, 24, 0.2, 0.5),
  tick(26),
  ...CURVE.flatMap((pitch, i) => head(pitch, 26 + i, 0.07, 0.5)),
];

export const YOUR_CLASS_SOUNDS = {
  ambient: {
    label: 'Your class ambient',
    volume: 0.68,
    loop: true,
    seconds: LOOP,
    grid: BEAT,
    rate: 16000,
    fade: 1.5,
    echo: { every: BEAT * 0.75, keep: 0.36 },
    voices: [
      { wave: 'sine', from: 1058 / LOOP, length: LOOP, gain: 0.05, attack: 0, curve: 0 },
      ...pulse(D / 2, 0, 16, 1000, 0.04),
      ...pulse(B / 4, SECTION, 16, 1500, 0.046),
      ...pulse(G / 4, SECTION * 2, 8, 2100, 0.052),
      ...pulse(A / 4, SECTION * 2 + CHORD, 8, 2800, 0.058),
      ground(D / 4, 0, SECTION, 0.1),
      ground(B / 8, SECTION, SECTION, 0.11),
      ground(G / 8, SECTION * 2, CHORD, 0.12),
      ground(A / 8, SECTION * 2 + CHORD, CHORD, 0.12),
      ...strings([D / 4, D / 2, A / 2, D, A], 0, SECTION, 0.015),
      ...strings([B / 4, D / 2, B / 2, D, B], SECTION, SECTION, 0.017),
      ...strings([G / 4, D / 2, G / 2, B / 2, D, B], SECTION * 2, CHORD, 0.018),
      ...strings([A / 4, E / 2, A / 2, E, A, E * 2], SECTION * 2 + CHORD, CHORD, 0.02),
      ...air([D, A], 0, SECTION, 0.006),
      ...air([D, B], SECTION, SECTION, 0.007),
      ...air([D, G], SECTION * 2, CHORD, 0.008),
      ...air([E, A], SECTION * 2 + CHORD, CHORD, 0.009),
      ...line(A, CHORD, CHORD, 0.03),
      ...line(B, SECTION, CHORD, 0.034),
      ...line(D * 2, SECTION + CHORD, CHORD, 0.038),
      ...line(B, SECTION * 2, CHORD, 0.04),
      ...line(E * 2, SECTION * 2 + CHORD, CHORD, 0.044),
      ...timpani(0, 0.3),
      ...timpani(SECTION, 0.3),
      ...timpani(SECTION * 2, 0.32),
      ...timpani(SECTION * 2 + CHORD, 0.34),
      ...[0.12, 0.17, 0.23, 0.3].flatMap((gain, hit) => drum(LOOP - BEAT * 2 + hit * (BEAT / 2), gain)),
      {
        wave: 'noise',
        from: 400,
        to: 4200,
        at: LOOP - CHORD,
        length: CHORD,
        gain: 0.05,
        soft: 2600,
        attack: 2.2,
        curve: 0.6,
      },
    ],
  },
  assembly: {
    label: 'The relic printing',
    volume: 1,
    trim: 1.3,
    loop: true,
    seconds: HALF * 32,
    grid: BEAT,
    fade: 0.4,
    echo: { every: BEAT * 0.75, keep: 0.3 },
    voices: [
      { wave: 'noise', from: 9000, length: HALF * 32, gain: 0.014, soft: 2600, attack: 0, curve: 0 },
      { wave: 'sine', from: 705 / (HALF * 32), length: HALF * 32, gain: 0.015, attack: 0, curve: 0 },
      ...layer,
    ],
  },
  reveal: {
    label: 'Your class is revealed',
    volume: 0.85,
    echo: { every: 0.12, keep: 0.5, times: 9 },
    trim: 0.6,
    voices: [
      { wave: 'sine', from: 170, to: 36, length: 1, gain: 0.5, curve: 1.3 },
      { wave: 'noise', from: 6000, to: 400, length: 0.5, gain: 0.34, soft: 4200, attack: 0.004, curve: 1.6 },
      ...drum(0, 0.5),
      ...drum(BEAT * 2, 0.34),
      ...drum(BEAT * 3, 0.42),
      ...particles(30, 1200, 5200, 1.6, 1.4, 0.05),
      ...[D / 4, D / 2, A / 2, D, A, D * 2].flatMap((from, i) => full(from, 0.05 + i * 0.03, 4.6, 0.11)),
      ...horn(D, 0.05, 0.3, 0.12),
      ...horn(A, BEAT, 0.3, 0.12),
      ...horn(D * 2, BEAT * 2, 4, 0.13),
      ...horn(A, BEAT * 2, 4, 0.08),
      ...horn(D / 2, BEAT * 2, 4, 0.1),
      ...[D / 2, A / 2].flatMap((from) => spoken(from, BEAT * 2, 3, 0.05, 1500)),
      { wave: 'noise', from: 7000, at: BEAT * 2, length: 3.4, gain: 0.16, soft: 900, attack: 0.3, curve: 1.3 },
      ...particles(18, 1500, 4200, 2.4, 1.2, 0.035, BEAT * 3),
    ],
  },
  named: {
    label: 'The class is yours',
    volume: 0.55,
    echo: { every: 0.14, keep: 0.35, times: 4 },
    voices: [
      ...horn(A, 0, 0.3, 0.2),
      ...horn(D * 2, 0.28, 1.4, 0.21),
      ...[D / 2, A / 2, D].flatMap((from, i) => full(from, 0.28 + i * 0.03, 1.6, 0.15)),
    ],
  },
  gate: {
    label: 'The gate opens',
    volume: 0.45,
    echo: { every: 0.09, keep: 0.4, times: 5 },
    voices: [
      { wave: 'noise', from: 400, to: 900, length: 3, gain: 0.5, soft: 380, attack: 0.3, curve: 0.9 },
      { wave: 'noise', from: 1200, to: 2400, length: 2.8, gain: 0.06, soft: 1800, bits: 3, attack: 0.3, curve: 1.1 },
      { wave: 'triangle', from: 55, to: 80, length: 3, gain: 0.34, soft: 400, attack: 0.3, curve: 0.9 },
      ...count(6).flatMap((i) => drum(0.15 + i * 0.5 + scatter(i + 3) * 0.15, 0.16)),
      { wave: 'sine', from: 147, to: 294, at: 1.6, length: 1.4, gain: 0.12, attack: 0.8, curve: 1 },
    ],
  },
  beam: {
    label: 'The beam is ready',
    volume: 0.5,
    echo: { every: 0.12, keep: 0.4, times: 5 },
    voices: [
      { wave: 'noise', from: 400, to: 5200, length: 0.6, gain: 0.42, soft: 3200, attack: 0.35, curve: 1 },
      ...[D / 2, A / 2, D].flatMap((from, i) => full(from, 0.45 + i * 0.03, 1.8, 0.2)),
      ...particles(16, 1400, 4600, 1.2, 1.3, 0.05, 0.45),
    ],
  },
} satisfies Record<string, RunnerSound>;
