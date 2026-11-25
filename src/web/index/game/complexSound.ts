import { A, B, BARS, D, drum, E, each, G, HELD, pad, spoken } from './levelSound';
import { note, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 1 / 3;
const CHORD = BEAT * 8;
const BEATS = BARS / BEAT;
const MID = [D, E, G, A, B];

const count = (length: number) => Array.from({ length }, (_, i) => i);

/** A machine's line of sixteen notes to the bar: root, fifth, octave, in a pattern that turns over every six. */
const circuit = (root: number, at: number): Voice[] =>
  each(32, (i) => ({
    wave: 'square',
    from: root * ([1, 2, 1.5, 1, 2, 1.5][i % 6] ?? 1),
    at: at + i * (BEAT / 4),
    length: 0.085,
    gain: i % 4 ? 0.026 : 0.04,
    soft: 1500,
    bits: 2,
    attack: 0.003,
    curve: 1.7,
  }));

/** A rough low note between every pair of beats, so the bass pushes where the drum is not. */
const push = (from: number, at: number): Voice[] =>
  each(8, (i) => ({
    wave: 'square',
    from,
    at: at + i * BEAT + BEAT / 2,
    length: 0.2,
    gain: 0.1,
    soft: 600,
    bits: 3,
    attack: 0.005,
    curve: 1.6,
  }));

/** Three short rough notes off the beat, twice a chord: a signal going out. */
const signal = (from: number, at: number): Voice[] =>
  [0.5, 1.25, 2, 4.5, 5.25, 6].map((beat, i) => ({
    wave: 'pulse',
    from: i % 3 === 2 ? from * 1.5 : from,
    at: at + beat * BEAT,
    length: 0.16,
    gain: 0.038,
    soft: 1700,
    bits: 3,
    attack: 0.004,
    curve: 1.5,
  }));

/** A packet crossing the network: five fast mid notes at a scattered moment. */
const packet = (i: number): Voice[] =>
  each(5, (k) => ({
    wave: 'pulse',
    from: MID[Math.floor(scatter(i * 5 + k) * MID.length)] ?? D,
    at: i * 2 + 0.9 + scatter(i + 40) * 0.6 + k * 0.04,
    length: 0.035,
    gain: 0.013,
    soft: 2200,
    bits: 3,
    curve: 2,
  }));

const drums: Voice[] = [
  ...count(BEATS).flatMap((i) => drum(i * BEAT, 0.19)),
  ...count(BEATS / 2).map(
    (i): Voice => ({
      wave: 'noise',
      from: 2600,
      to: 1200,
      at: i * BEAT * 2 + BEAT,
      length: 0.08,
      gain: 0.06,
      bits: 3,
      curve: 2.2,
    }),
  ),
  ...each(
    BEATS * 4,
    (i): Voice => ({
      wave: 'noise',
      from: 6000,
      at: i * (BEAT / 4),
      length: 0.018,
      gain: i % 4 === 2 ? 0.018 : 0.007,
      bits: 3,
      curve: 3,
    }),
  ),
];

/** A tower links on one of five low scale steps, by where it stands in the network. */
export const towerPitch = (tower: number) => note(Math.max(0, tower) % 5) / note(0);

export const COMPLEX_SOUNDS = {
  ambient: {
    label: 'The complex ambient',
    volume: 0.8,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: BEAT * 0.75, keep: 0.2 },
    voices: [
      { wave: 'square', from: 73.4375, gain: 0.04, soft: 350, bits: 2, flutter: 3, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.03, soft: 300, ...HELD },
      ...drums,
      ...[D / 2, G / 4, B / 4, A / 4, G / 4, A / 4].flatMap((root, i) => push(root, i * CHORD)),
      ...[D / 2, G / 2, B / 2, A / 2, G / 2, A / 2].flatMap((root, i) => circuit(root, i * CHORD)),
      ...[A, B, D * 2, E * 2, D * 2, E * 2].flatMap((from, i) => signal(from / 2, i * CHORD)),
      ...pad(D / 2, 0, 0.045),
      ...pad(A / 2, 0, 0.04),
      ...pad(G / 2, CHORD, 0.045),
      ...pad(D, CHORD, 0.04),
      ...pad(B / 2, CHORD * 2, 0.045),
      ...pad(D, CHORD * 2, 0.04),
      ...pad(A / 2, CHORD * 3, 0.045),
      ...pad(E, CHORD * 3, 0.04),
      ...pad(G / 2, CHORD * 4, 0.045),
      ...pad(B / 2, CHORD * 4, 0.04),
      ...pad(A / 2, CHORD * 5, 0.045),
      ...pad(E, CHORD * 5, 0.04),
      ...count(8).flatMap(packet),
    ],
  },
  hum: {
    label: 'The network running',
    volume: 0.4,
    loop: true,
    seconds: 4,
    rate: 16000,
    fade: 1,
    voices: [
      { wave: 'square', from: 110, length: 4, gain: 0.07, soft: 500, bits: 3, attack: 0, curve: 0, flutter: 2 },
      { wave: 'pulse', from: 147, length: 4, gain: 0.04, soft: 600, attack: 0, curve: 0, flutter: 12 },
      { wave: 'pulse', from: 220, length: 4, gain: 0.025, soft: 800, attack: 0, curve: 0, flutter: 7 },
      { wave: 'noise', from: 7000, length: 4, gain: 0.05, soft: 700, attack: 0, curve: 0 },
    ],
  },
  tower: {
    label: 'A tower links',
    volume: 0.5,
    echo: { every: 0.045, keep: 0.6, times: 8 },
    voices: [
      ...spoken(note(0) / 2, 0, 0.1, 0.5, 1800),
      ...spoken((note(0) / 2) * 1.5, 0.12, 0.22, 0.5, 1800),
      { wave: 'noise', from: 250, to: 1600, length: 0.34, gain: 0.3, soft: 1000, attack: 0.2, curve: 1 },
      { wave: 'noise', from: 3000, to: 1400, at: 0.34, length: 0.02, gain: 0.3, bits: 3, curve: 3 },
    ],
  },
  lit: {
    label: 'Network lit',
    volume: 0.6,
    echo: { every: 0.14, keep: 0.4, times: 5 },
    voices: [
      { wave: 'square', from: D / 4, to: D, steps: 8, length: 0.6, gain: 0.3, soft: 1200, bits: 3, curve: 0.9 },
      { wave: 'noise', from: 300, to: 4000, length: 0.6, gain: 0.26, soft: 2400, attack: 0.4, curve: 1 },
      ...drum(0.6, 0.45),
      ...drum(0.6 + BEAT, 0.34),
      ...[D / 2, A / 2, D, A].flatMap((from, i) => spoken(from, 0.6 + i * 0.05, 1.6, 0.2, 1600)),
      ...count(3).flatMap((i) =>
        each(
          5,
          (k): Voice => ({
            wave: 'pulse',
            from: MID[(i + k) % MID.length] ?? D,
            at: 0.9 + i * 0.4 + k * 0.04,
            length: 0.035,
            gain: 0.07,
            soft: 2200,
            bits: 3,
            curve: 2,
          }),
        ),
      ),
    ],
  },
} satisfies Record<string, RunnerSound>;
