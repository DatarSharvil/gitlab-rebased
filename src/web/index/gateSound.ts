import { A, B, BARS, D, E, G, HELD, synth } from './game/levelSound';
import type { RunnerSound, Voice } from './game/runnerSound';

/** The beat the gate keeps, which anything played over its track starts on. */
export const GATE_BEAT = 0.5;

/** Synth strings holding a chord: every note swells in slowly and is held for the whole of its section. */
const strings = (notes: number[], at: number, length: number, gain: number): Voice[] =>
  notes.flatMap((from) => synth(from, at, length + 0.8, gain, 1700, 1.6));

/** One long note of the run's tune, on a brighter synth with a slow start, and a quiet copy an octave up. */
const line = (from: number, at: number, length: number, gain = 0.03): Voice[] => [
  ...synth(from, at, length, gain, 2400, 0.3),
  ...synth(from * 2, at, length, gain * 0.25, 3200, 0.6),
];

/** The gate breathing: a soft low beat every two seconds, the second of each pair lighter. */
const breath: Voice[] = Array.from({ length: BARS / 2 }, (_, i) => ({
  wave: 'sine' as const,
  from: 92,
  to: 58,
  at: i * 2,
  length: 0.34,
  gain: i % 2 ? 0.05 : 0.08,
  attack: 0.01,
  curve: 1.8,
}));

const tick = (at: number, gain: number): Voice => ({
  wave: 'noise',
  from: 3200,
  to: 1900,
  at,
  length: 0.012,
  gain,
  soft: 3400,
  curve: 3,
});

/** What every page on the gate field shares: its track, and the sounds of choosing and of leaving it. */
export const GATE = {
  ambient: {
    label: 'The gate',
    volume: 0.6,
    trim: 2,
    loop: true,
    seconds: BARS,
    rate: 16000,
    grid: GATE_BEAT,
    fade: 2,
    echo: { every: 0.375, keep: 0.34 },
    voices: [
      { wave: 'sine', from: 73.4375, gain: 0.06, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 110, gain: 0.035, flutter: 0.0625, ...HELD },
      ...breath,
      ...strings([D / 4, D / 2, A / 2, D, A], 0, 8, 0.013),
      ...strings([G / 4, D / 2, G / 2, B / 2, D], 8, 4, 0.014),
      ...strings([A / 4, E / 2, A / 2, E, A], 12, 4, 0.015),
      ...line(D, 2, 1.6),
      ...line(E, 3.5, 1.6),
      ...line(A, 5, 2.8),
      ...line(B, 10, 2.2),
      ...line(A, 12.5, 2.6),
    ],
  },
  enter: {
    label: 'Sign in',
    volume: 0.5,
    echo: { every: 0.12, keep: 0.35, times: 4 },
    voices: [
      { wave: 'sine', from: 150, to: 62, length: 0.16, gain: 0.5, curve: 2 },
      { wave: 'noise', from: 500, to: 5200, length: 0.4, gain: 0.26, soft: 3200, attack: 0.2, curve: 1 },
      ...synth(D, 0, 0.14, 0.09, 2600, 0.004),
      ...synth(E, 0.1, 0.14, 0.09, 2600, 0.004),
      ...synth(A, 0.2, 0.7, 0.1, 2600, 0.004),
      ...synth(D / 2, 0.2, 0.7, 0.06, 1500, 0.02),
    ],
  },
  leaving: {
    label: 'Into the run',
    volume: 0.55,
    echo: { every: 0.12, keep: 0.4, times: 5 },
    voices: [
      { wave: 'noise', from: 300, to: 6500, length: 1.1, gain: 0.4, soft: 4000, attack: 0.8, curve: 0.8 },
      { wave: 'noise', from: 7000, length: 1.2, gain: 0.3, soft: 500, attack: 0.9, curve: 0.8 },
      ...synth(D / 2, 0, 1.2, 0.07, 1500, 0.9),
      ...synth(A / 2, 0, 1.2, 0.06, 1500, 0.9),
      { wave: 'sine', from: 60, to: 150, length: 1.15, gain: 0.3, attack: 0.9, curve: 0.8 },
    ],
  },
  moved: {
    label: 'The cursor moves',
    volume: 0.3,
    voices: [tick(0, 0.5), { wave: 'sine', from: 330, length: 0.06, gain: 0.3, attack: 0.004, curve: 2.4 }],
  },
  opened: {
    label: 'A menu opens',
    volume: 0.35,
    voices: [
      { wave: 'noise', from: 900, to: 3600, length: 0.2, gain: 0.5, soft: 2800, attack: 0.08, curve: 1.2 },
      { wave: 'sine', from: 196, to: 262, length: 0.18, gain: 0.3, attack: 0.02, curve: 1.6 },
    ],
  },
  shut: {
    label: 'Back',
    volume: 0.3,
    voices: [
      { wave: 'noise', from: 3600, to: 900, length: 0.2, gain: 0.5, soft: 2800, attack: 0.02, curve: 1.4 },
      { wave: 'sine', from: 262, to: 196, length: 0.18, gain: 0.3, attack: 0.02, curve: 1.6 },
    ],
  },
} satisfies Record<string, RunnerSound>;
