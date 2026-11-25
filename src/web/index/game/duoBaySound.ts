import { A, B, BARS, D, E, each, G, HELD, pad, spoken } from './levelSound';
import { note, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.5;
const STEP = BEAT / 4;
const BEATS = BARS / BEAT;
const ROOM = { every: 0.045, keep: 0.6, times: 8 } as const;
const HALL = { every: 0.06, keep: 0.62, times: 9 } as const;
const MID = [A, B, D * 2, E * 2];
const VOICE = note(0) / 2;

/** A machine's line: one short two-bit note every sixteenth, the pattern played four times over a chord. */
const sequence = (pattern: number[], at: number): Voice[] =>
  each(32, (i) => ({
    wave: 'square',
    from: pattern[i % pattern.length] ?? D,
    at: at + i * STEP,
    length: 0.11,
    gain: i % 4 ? 0.03 : 0.045,
    soft: 1800,
    bits: 2,
    attack: 0.003,
    curve: 1.8,
  }));

/** A rough low note on every beat of a chord, the first and fifth leaned on. */
const drive = (from: number, at: number): Voice[] =>
  each(8, (i) => ({
    wave: 'square',
    from,
    at: at + i * BEAT,
    length: 0.42,
    gain: i % 4 ? 0.085 : 0.12,
    soft: 700,
    bits: 3,
    attack: 0.006,
    curve: 1.6,
  }));

const drums: Voice[] = [
  ...each(BEATS, (i): Voice => ({ wave: 'sine', from: 130, to: 45, at: i * BEAT, length: 0.13, gain: 0.16 })),
  ...each(
    BEATS / 2,
    (i): Voice => ({
      wave: 'noise',
      from: 2600,
      to: 1200,
      at: i * BEAT * 2 + BEAT,
      length: 0.09,
      gain: 0.05,
      bits: 3,
      curve: 2.2,
    }),
  ),
  ...each(
    BEATS,
    (i): Voice => ({
      wave: 'noise',
      from: 6000,
      at: i * BEAT + BEAT / 2,
      length: 0.03,
      gain: 0.014,
      bits: 3,
      curve: 3,
    }),
  ),
];

/** A burst of six fast notes, like a tape reader catching up. */
const chatter = (burst: number): Voice[] =>
  each(6, (i) => ({
    wave: 'pulse',
    from: MID[Math.floor(scatter(burst * 6 + i) * MID.length)] ?? A,
    at: burst * 2.5 + 1.25 + i * 0.045,
    length: 0.04,
    gain: 0.014,
    soft: 2400,
    bits: 3,
    curve: 2,
  }));

/** A letter is spoken on the scale step its five punched bits count to, inside one low octave. */
export const letterPitch = (bits: string) => note(Number.parseInt(bits, 2) % 5) / note(0);

export const DUO_BAY_SOUNDS = {
  ambient: {
    label: 'Duo bay ambient',
    volume: 1,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: STEP * 1.5, keep: 0.25 },
    voices: [
      { wave: 'square', from: 73.4375, gain: 0.05, soft: 350, bits: 2, flutter: 2, ...HELD },
      { wave: 'square', from: 110, gain: 0.03, soft: 600, bits: 3, flutter: 2, ...HELD },
      { wave: 'pulse', from: 146.875, gain: 0.02, soft: 500, flutter: 8, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.05, soft: 300, flutter: 0.125, ...HELD },
      ...drums,
      ...drive(D / 2, 0),
      ...drive(E / 2, 4),
      ...drive(G / 4, 8),
      ...drive(A / 4, 12),
      ...pad(D / 2, 0, 0.05),
      ...pad(A / 2, 0, 0.04),
      ...pad(E / 2, 4, 0.05),
      ...pad(B / 2, 4, 0.04),
      ...pad(G / 2, 8, 0.05),
      ...pad(D, 8, 0.04),
      ...pad(A / 2, 12, 0.05),
      ...pad(E, 12, 0.04),
      ...sequence([D / 2, A / 2, D, A / 2, E, A / 2, D, A / 2], 0),
      ...sequence([E / 2, B / 2, E, B / 2, A, B / 2, E, B / 2], 4),
      ...sequence([G / 2, D, G, D, B, D, G, D], 8),
      ...sequence([A / 2, E, A, E, B, E, A, E], 12),
      ...[0, 1, 2, 3, 4, 5].flatMap(chatter),
    ],
  },
  letter: {
    label: 'A letter is encoded',
    volume: 0.58,
    echo: HALL,
    voices: [
      ...spoken(VOICE, 0, 0.12, 0.7, 2200),
      { wave: 'noise', from: 1500, to: 600, length: 0.015, gain: 0.12, bits: 3, curve: 3 },
    ],
  },
  construct: {
    label: 'A construct wakes',
    volume: 0.42,
    echo: ROOM,
    voices: [
      { wave: 'square', from: D / 4, to: D / 2, steps: 4, length: 0.3, gain: 0.4, soft: 900, bits: 3, curve: 1 },
      { wave: 'pulse', from: 110, length: 0.3, gain: 0.2, soft: 600, flutter: 20, attack: 0.05, curve: 1 },
      { wave: 'noise', from: 200, to: 1200, length: 0.3, gain: 0.3, soft: 900, attack: 0.15, curve: 1 },
    ],
  },
  chorus: {
    label: 'Chorus read',
    volume: 0.5,
    echo: ROOM,
    voices: [
      { wave: 'noise', from: 300, to: 2500, length: 0.5, gain: 0.22, soft: 1500, attack: 0.3, curve: 1 },
      ...[D / 2, A / 2, D, E].flatMap((from, i) => spoken(from, i * 0.09, 0.8, 0.24)),
    ],
  },
} satisfies Record<string, RunnerSound>;
