import { A, B, BARS, bass, D, E, each, far, G, HELD, pad, walk } from './levelSound';
import { note, particles, type RunnerSound, type Voice } from './runnerSound';

const BEAT = 0.5;

/** A rubber stamp coming down on paper: a soft low knock and the slap of the sheet under it. */
const knock = (at: number, gain: number): Voice[] => [
  { wave: 'sine', from: 160, to: 70, at, length: 0.12, gain, curve: 2 },
  { wave: 'noise', from: 1600, to: 700, at, length: 0.04, gain: gain * 0.6, soft: 1200, curve: 2.4 },
];

/** A clock on the studio wall, ticking every second, the tock between quieter. */
const clock: Voice[] = each(
  BARS * 2,
  (i): Voice => ({
    wave: 'noise',
    from: i % 2 ? 3800 : 5200,
    at: i * BEAT,
    length: 0.018,
    gain: i % 2 ? 0.01 : 0.016,
    soft: 6000,
    bits: 3,
    curve: 3,
  }),
);

export const STUDIO_SOUNDS = {
  ambient: {
    label: 'The studio ambient',
    volume: 0.7,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.1, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 220, gain: 0.06, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.05, soft: 500, flutter: 0.1875, ...HELD },
      ...particles(16, 4300, 4700, 15.4, 1, 0.006),
      ...clock,
      ...bass(D / 2, 0),
      ...bass(B / 4, 4),
      ...bass(G / 4, 8),
      ...bass(A / 4, 12),
      ...pad(D / 2, 0, 0.06),
      ...pad(A / 2, 0, 0.04),
      ...pad(B / 2, 4, 0.06),
      ...pad(D, 4, 0.04),
      ...pad(G / 2, 8, 0.06),
      ...pad(B / 2, 8, 0.04),
      ...pad(A / 2, 12, 0.06),
      ...pad(E, 12, 0.04),
      ...walk([D, A, D * 2, A, E * 2, A, D * 2, A], 0, BEAT),
      ...walk([B / 2, D, B, D, A, D, B, D], 4, BEAT),
      ...walk([G / 2, D, G, D, B, D, G, D], 8, BEAT),
      ...walk([A / 2, E, A, E, B, E, A, E], 12, BEAT),
      far(D * 4, 1.5),
      far(B * 2, 5.5),
      far(G * 2, 9.5),
      far(E * 4, 13.5),
    ],
  },
  stamp: {
    label: 'An approval stamped',
    volume: 0.4,
    voices: [
      ...knock(0, 0.6),
      { wave: 'triangle', from: note(0), at: 0.02, length: 0.14, gain: 0.3, soft: 1800, attack: 0.004, curve: 2.4 },
    ],
  },
  hung: {
    label: 'A design hung',
    volume: 0.4,
    echo: { every: 0.11, keep: 0.25 },
    voices: [
      { wave: 'noise', from: 900, to: 400, length: 0.05, gain: 0.3, soft: 800, curve: 2.2 },
      { wave: 'sine', from: A * 2, at: 0.03, length: 0.7, gain: 0.35, attack: 0.005, curve: 2.4 },
      { wave: 'sine', from: E * 4, at: 0.09, length: 0.6, gain: 0.2, attack: 0.005, curve: 2.6 },
    ],
  },
  signed: {
    label: 'Signed off',
    volume: 0.5,
    echo: { every: 0.12, keep: 0.3 },
    voices: [
      ...knock(0, 0.5),
      ...[D / 2, A / 2, D, E, A].map(
        (from, i): Voice => ({
          wave: 'sine',
          from,
          at: 0.08 + i * 0.05,
          length: 1.3,
          gain: 0.13,
          attack: 0.15,
          curve: 1.6,
        }),
      ),
      { wave: 'triangle', from: D / 2, at: 0.08, length: 1.2, gain: 0.12, soft: 700, attack: 0.15, curve: 1.6 },
    ],
  },
} satisfies Record<string, RunnerSound>;
