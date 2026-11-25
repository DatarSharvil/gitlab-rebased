import { A, B, BARS, D, drum, E, each, G, HELD, horn, pad } from './levelSound';
import { note, particles, type RunnerSound, type Voice } from './runnerSound';

const BEAT = 0.4;
const CHORD = BEAT * 8;
const CHORDS = BARS / CHORD;
const BEATS = BARS / BEAT;

/** A rough low line that never lets up: sixteen to a bar, the root with its fifth and octave thrown in. */
const grind = (root: number, at: number): Voice[] =>
  each(32, (i) => ({
    wave: 'square',
    from: root * ([1, 1, 1.5, 1, 2, 1, 1.5, 1][i % 8] ?? 1),
    at: at + i * (BEAT / 4),
    length: 0.1,
    gain: i % 4 ? 0.026 : 0.04,
    soft: 1100,
    bits: 3,
    attack: 0.003,
    curve: 1.7,
  }));

/** A heavy low note on every beat of a chord. */
const tread = (from: number, at: number): Voice[] =>
  each(8, (i) => ({
    wave: 'square',
    from,
    at: at + i * BEAT,
    length: 0.34,
    gain: i % 4 ? 0.075 : 0.1,
    soft: 500,
    bits: 4,
    attack: 0.006,
    curve: 1.6,
  }));

const count = (length: number) => Array.from({ length }, (_, i) => i);

const drums: Voice[] = [
  ...count(BEATS).flatMap((i) => drum(i * BEAT, i % 2 ? 0.13 : 0.2)),
  ...each(
    BEATS / 2,
    (i): Voice => ({
      wave: 'noise',
      from: 2400,
      to: 1200,
      at: i * BEAT * 2 + BEAT,
      length: 0.07,
      gain: 0.05,
      bits: 3,
      curve: 2.2,
    }),
  ),
  ...count(CHORDS).flatMap((chord) =>
    [0.1, 0.14, 0.19].flatMap((gain, hit) => drum((chord + 1) * CHORD - BEAT + (hit + 1) * (BEAT / 4), gain)),
  ),
  ...each(
    BEATS * 2,
    (i): Voice => ({
      wave: 'noise',
      from: 6500,
      at: i * (BEAT / 2),
      length: 0.025,
      gain: i % 2 ? 0.016 : 0.008,
      bits: 3,
      curve: 3,
    }),
  ),
];

/** A stone knocked awake: a dull tap with a warm note in it. */
const knock = (from: number, at: number, gain: number): Voice[] => [
  { wave: 'triangle', from, at, length: 0.1, gain, soft: 1000, attack: 0.003, curve: 2.6 },
  { wave: 'sine', from, at, length: 0.3, gain: gain * 0.5, attack: 0.01, curve: 2 },
  { wave: 'noise', from: 1800, to: 700, at, length: 0.02, gain: gain * 0.4, soft: 1500, curve: 3 },
];

/** A month sounds higher the later it comes in the year, twelve scale steps from the foot to the top. */
export const monthPitch = (month: number) => note(Math.max(0, Math.min(11, month))) / note(0);

export const BIG_CLIMB_SOUNDS = {
  ambient: {
    label: 'The big climb ambient',
    volume: 0.58,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: BEAT * 0.75, keep: 0.2 },
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.07, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 220, gain: 0.05, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.004, soft: 1400, ...HELD },
      ...drums,
      ...tread(G / 4, 0),
      ...tread(A / 4, CHORD),
      ...tread(B / 4, CHORD * 2),
      ...tread(D / 2, CHORD * 3),
      ...tread(D / 2, CHORD * 4),
      ...grind(G / 2, 0),
      ...grind(A / 2, CHORD),
      ...grind(B / 2, CHORD * 2),
      ...grind(D / 2, CHORD * 3),
      ...grind(D, CHORD * 4),
      ...pad(G / 4, 0, 0.05),
      ...pad(D / 2, 0, 0.05),
      ...pad(A / 4, CHORD, 0.05),
      ...pad(E / 2, CHORD, 0.05),
      ...pad(B / 4, CHORD * 2, 0.05),
      ...pad(D / 2, CHORD * 2, 0.05),
      ...pad(D / 2, CHORD * 3, 0.05),
      ...pad(A / 2, CHORD * 3, 0.05),
      ...pad(D / 2, CHORD * 4, 0.05),
      ...pad(A / 2, CHORD * 4, 0.04),
      ...horn(A, 0.2, 2.6, 0.06),
      ...horn(B, CHORD + 0.2, 2.6, 0.06),
      ...horn(D * 2, CHORD * 2 + 0.2, 2.6, 0.06),
      ...horn(E * 2, CHORD * 3 + 0.2, 1.6, 0.055),
      ...horn(A * 2, CHORD * 3 + 1.8, 1.2, 0.035),
      ...horn(D * 2, CHORD * 4 + 0.2, 2.6, 0.06),
      ...horn(A, CHORD * 4 + 0.2, 2.6, 0.04),
    ],
  },
  thinAir: {
    label: 'Thin air',
    volume: 0.3,
    loop: true,
    seconds: 8,
    rate: 16000,
    fade: 1.5,
    voices: [
      { wave: 'sine', from: 293.625, length: 8, gain: 0.07, attack: 0, curve: 0, flutter: 0.125 },
      { wave: 'sine', from: 440, length: 8, gain: 0.05, attack: 0, curve: 0, flutter: 0.25 },
      { wave: 'sine', from: 587.375, length: 8, gain: 0.025, attack: 0, curve: 0, flutter: 0.375 },
      { wave: 'noise', from: 7000, length: 8, gain: 0.03, soft: 900, attack: 0, curve: 0, flutter: 0.125 },
    ],
  },
  stone: {
    label: 'A month is found',
    volume: 0.4,
    echo: { every: 0.14, keep: 0.3 },
    voices: knock(note(0) / 2, 0, 0.6),
  },
  rising: {
    label: 'The peak month rises',
    volume: 0.5,
    voices: [
      { wave: 'noise', from: 500, to: 900, length: 1.6, gain: 0.5, soft: 380, attack: 0.3, curve: 1 },
      { wave: 'noise', from: 1400, to: 2400, length: 1.5, gain: 0.07, bits: 3, soft: 1800, attack: 0.3, curve: 1.2 },
      { wave: 'triangle', from: D / 4, to: D / 2, length: 1.6, gain: 0.3, soft: 500, attack: 0.3, curve: 1 },
    ],
  },
  peak: {
    label: 'Your peak',
    volume: 0.66,
    echo: { every: 0.16, keep: 0.4, times: 5 },
    voices: [
      { wave: 'noise', from: 400, to: 5200, length: 0.6, gain: 0.3, soft: 3200, attack: 0.3, curve: 1 },
      ...drum(0.3, 0.45),
      ...drum(0.58, 0.34),
      ...drum(0.86, 0.5),
      ...drum(1.98, 0.3),
      ...horn(D, 0.3, 0.45, 0.16),
      ...horn(A, 0.58, 0.45, 0.17),
      ...horn(D * 2, 0.86, 2.8, 0.18),
      ...horn(A, 0.86, 2.8, 0.12),
      ...horn(D / 2, 0.86, 2.8, 0.14),
      ...horn(D / 4, 0.86, 2.8, 0.1),
      ...particles(22, 2200, 5600, 1.6, 1.3, 0.07, 0.86),
    ],
  },
  lift: {
    label: 'The service lift rises',
    volume: 0.45,
    voices: [
      { wave: 'square', from: 55, to: 110, length: 1.2, gain: 0.3, soft: 500, bits: 3, attack: 0.15, curve: 1 },
      { wave: 'pulse', from: 110, to: 165, length: 1.2, gain: 0.16, soft: 700, flutter: 18, attack: 0.15, curve: 1 },
      { wave: 'noise', from: 300, to: 1400, length: 1.2, gain: 0.25, soft: 900, attack: 0.3, curve: 1 },
      { wave: 'noise', from: 2000, to: 900, length: 0.03, gain: 0.3, bits: 3, curve: 3 },
    ],
  },
  summit: {
    label: 'Summit',
    volume: 0.5,
    echo: { every: 0.16, keep: 0.35, times: 4 },
    voices: [
      ...knock(D, 0, 0.5),
      ...[D, A, D * 2].map(
        (from, i): Voice => ({
          wave: 'sine',
          from,
          at: 0.05 + i * 0.05,
          length: 1.2,
          gain: 0.17,
          attack: 0.2,
          curve: 1.5,
        }),
      ),
    ],
  },
} satisfies Record<string, RunnerSound>;
