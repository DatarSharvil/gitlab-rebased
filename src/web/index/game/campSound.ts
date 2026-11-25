import { A, B, BARS, bass, D, E, each, G, HELD, paced, pad } from './levelSound';
import { note, particles, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.5;

/** One snap of burning wood: a few milliseconds of rough noise, at a scattered moment, pitch and strength. */
const crackle = (i: number, within: number, at = 0, gain = 0.02): Voice => ({
  wave: 'noise',
  from: 1800 + scatter(i + 3) * 3200,
  at: at + scatter(i + 11) * within,
  length: 0.008 + scatter(i + 5) * 0.022,
  gain: gain * (0.4 + scatter(i + 7) * 0.6),
  bits: 3,
  curve: 2.5,
});

/** A note of the tune, on something like a harmonica: reedy, a little wavering, held a while. */
const reed = (from: number, at: number, length = 1.4): Voice => ({
  wave: 'pulse',
  from,
  at,
  length,
  gain: 0.05,
  soft: 2200,
  attack: 0.03,
  curve: 1.4,
  flutter: 6,
});

const STRUMS = [
  { at: 0, up: false },
  { at: 0.5, up: false },
  { at: 0.75, up: true },
  { at: 1.25, up: true },
  { at: 1.5, up: false },
  { at: 1.75, up: true },
];

/** A chord strummed for four seconds: down, down-up, up-down-up, twice, each string a moment after the last. */
const strummed = (strings: number[], at: number): Voice[] =>
  [0, 2].flatMap((bar) =>
    STRUMS.flatMap((strum) =>
      strings.map(
        (from, i): Voice => ({
          wave: 'pulse',
          from,
          at: at + bar + strum.at + (strum.up ? strings.length - 1 - i : i) * 0.014,
          length: 0.45,
          gain: strum.at === 0 ? 0.034 : strum.up ? 0.02 : 0.027,
          soft: 3200,
          attack: 0.002,
          curve: 2.6,
        }),
      ),
    ),
  );

/** A foot on the ground every second, a clap between, and a shaker on every half beat. */
const hands: Voice[] = [
  ...each(BARS, (i): Voice => ({ wave: 'sine', from: 120, to: 50, at: i, length: 0.14, gain: 0.17 })),
  ...[0, 0.012].flatMap((late) =>
    each(
      BARS,
      (i): Voice => ({
        wave: 'noise',
        from: 2200,
        to: 1400,
        at: i + BEAT + late,
        length: 0.07,
        gain: 0.05,
        bits: 3,
        curve: 2.4,
      }),
    ),
  ),
  ...each(
    BARS * 4,
    (i): Voice => ({
      wave: 'noise',
      from: 6500,
      at: i * (BEAT / 2),
      length: 0.025,
      gain: i % 2 ? 0.014 : 0.008,
      soft: 6000,
      curve: 3,
    }),
  ),
];

/** A block sounds higher the further the light has spread through the walls, eight steps in all. */
export const blockPitch = (lit: number, of: number) => note(Math.floor((8 * lit) / Math.max(1, of))) / note(0);

const TEMPO = 130;

export const CAMP_SOUNDS = {
  ambient: paced(
    {
      label: 'Camp ambient',
      volume: 0.9,
      loop: true,
      seconds: BARS,
      rate: 16000,
      fade: 1.5,
      voices: [
        { wave: 'sine', from: 146.875, gain: 0.08, flutter: 0.125, ...HELD },
        { wave: 'sine', from: 220, gain: 0.04, flutter: 0.0625, ...HELD },
        { wave: 'noise', from: 7000, gain: 0.035, soft: 250, flutter: 0.5, ...HELD },
        ...each(46, (i) => crackle(i, BARS, 0, 0.028)),
        ...particles(18, 4300, 4700, 15.4, 1, 0.006),
        ...hands,
        ...bass(D / 2, 0),
        ...bass(A / 4, 4),
        ...bass(G / 4, 8),
        ...bass(D / 2, 12),
        ...pad(D / 2, 0, 0.04),
        ...pad(A / 2, 0, 0.03),
        ...pad(A / 2, 4, 0.04),
        ...pad(E, 4, 0.03),
        ...pad(G / 2, 8, 0.04),
        ...pad(D, 8, 0.03),
        ...pad(D / 2, 12, 0.04),
        ...pad(A / 2, 12, 0.03),
        ...strummed([D / 2, A / 2, D, E, A], 0),
        ...strummed([A / 2, E, A, B, E * 2], 4),
        ...strummed([G / 2, D, G, B, D * 2], 8),
        ...strummed([D / 2, A / 2, D, E, A], 12),
        reed(A, 0.5),
        reed(B, 2),
        reed(D * 2, 3, 1.8),
        reed(B, 5),
        reed(A, 6.5, 1.8),
        reed(G, 8.5),
        reed(A, 10),
        reed(B, 11, 1.8),
        reed(A, 13),
        reed(D, 14.5, 1.8),
      ],
    },
    TEMPO,
  ),
  fire: {
    label: 'The fire catches',
    volume: 0.5,
    voices: [
      { wave: 'noise', from: 300, to: 2400, length: 0.5, gain: 0.5, soft: 1200, attack: 0.2, curve: 1.2 },
      { wave: 'noise', from: 7000, length: 1.6, gain: 0.3, soft: 300, attack: 0.3, curve: 1.5 },
      { wave: 'sine', from: 110, to: 73, length: 0.5, gain: 0.3, attack: 0.1, curve: 1.5 },
      ...each(26, (i) => crackle(i + 60, 1.5, 0.15, 0.22)),
    ],
  },
  block: {
    label: 'A block lights',
    volume: 0.26,
    voices: [
      { wave: 'triangle', from: note(0), length: 0.09, gain: 0.5, soft: 1400, attack: 0.004, curve: 2.5 },
      { wave: 'sine', from: note(0) / 2, length: 0.08, gain: 0.25, attack: 0.004, curve: 2.5 },
      { wave: 'noise', from: 2400, to: 1000, length: 0.012, gain: 0.12, bits: 3, curve: 3 },
    ],
  },
  made: {
    label: 'Camp made',
    volume: 0.5,
    echo: { every: 0.12, keep: 0.3 },
    voices: [
      ...[D / 2, D, A, D * 2].map(
        (from, i): Voice => ({ wave: 'sine', from, at: i * 0.05, length: 1.3, gain: 0.15, attack: 0.2, curve: 1.5 }),
      ),
      { wave: 'triangle', from: D / 2, length: 1.2, gain: 0.12, soft: 700, attack: 0.2, curve: 1.5 },
      ...each(10, (i) => crackle(i + 120, 0.8, 0.1, 0.1)),
    ],
  },
} satisfies Record<string, RunnerSound>;
