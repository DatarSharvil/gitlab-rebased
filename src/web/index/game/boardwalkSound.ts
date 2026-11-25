import { A, B, BARS, bass, D, E, far, G, HELD, pad, pulse, walk } from './levelSound';
import { note, particles, type RunnerSound, type Voice } from './runnerSound';

const BEAT = 0.5;

const tock = (from: number, at: number, gain: number): Voice[] => [
  { wave: 'triangle', from, at, length: 0.06, gain, soft: 1200, attack: 0.002, curve: 3 },
  { wave: 'noise', from: 2500, to: 800, at, length: 0.02, gain: gain * 0.6, soft: 2500, curve: 3 },
];

/** A plank sounds one of the five scale steps, by where it sits along the boardwalk. */
export const plankPitch = (plank: number) => note(plank % 5) / note(0);

export const BOARDWALK_SOUNDS = {
  ambient: {
    label: 'Boardwalk ambient',
    volume: 0.9,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    voices: [
      { wave: 'sine', from: 220, gain: 0.04, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.07, soft: 420, flutter: 0.1875, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.02, soft: 1100, flutter: 0.3125, ...HELD },
      ...pulse(BEAT),
      ...bass(D / 2, 0),
      ...bass(A / 4, 4),
      ...bass(B / 4, 8),
      ...bass(G / 4, 12),
      ...pad(D, 0, 0.06),
      ...pad(A, 0, 0.05),
      ...pad(E * 2, 0, 0.025),
      ...pad(A / 2, 4, 0.06),
      ...pad(E, 4, 0.05),
      ...pad(B, 4, 0.025),
      ...pad(B / 2, 8, 0.06),
      ...pad(D, 8, 0.05),
      ...pad(A, 8, 0.025),
      ...pad(G / 2, 12, 0.06),
      ...pad(B / 2, 12, 0.05),
      ...pad(D * 2, 12, 0.025),
      ...walk([D, A, D * 2, E * 2, A, D * 2, E * 2, A * 2, D, A, D * 2, E * 2, A * 2, E * 2, D * 2, A], 0, BEAT / 2),
      ...walk([A / 2, E, A, B, E, A, B, E * 2, A / 2, E, A, B, E * 2, B, A, E], 4, BEAT / 2),
      ...walk([B / 2, D, A, B, D, A, B, D * 2, B / 2, D, A, B, D * 2, B, A, D], 8, BEAT / 2),
      ...walk([G / 2, D, G, B, D, G, B, D * 2, G / 2, D, G, B, D * 2, B, G, D], 12, BEAT / 2),
      far(D * 4, 0, 0.03),
      far(E * 4, 2, 0.03),
      far(A * 2, 4, 0.03),
      far(B * 2, 6, 0.03),
      far(D * 4, 8, 0.03),
      far(B * 2, 10, 0.03),
      far(G * 2, 12, 0.03),
      far(A * 2, 14, 0.03),
    ],
  },
  plank: {
    label: 'A plank rises',
    volume: 0.3,
    voices: tock(D, 0, 0.5),
  },
  laid: {
    label: 'Boardwalk laid',
    volume: 0.5,
    echo: { every: 0.09, keep: 0.3 },
    voices: [
      { wave: 'noise', from: 500, to: 5000, length: 0.45, gain: 0.28, soft: 3000, attack: 0.28, curve: 1 },
      ...tock(D, 0, 0.4),
      ...tock(A, 0.11, 0.4),
      ...tock(D * 2, 0.22, 0.45),
      { wave: 'sine', from: 150, to: 70, at: 0.33, length: 0.12, gain: 0.4, curve: 2.5 },
      { wave: 'triangle', from: D / 2, at: 0.33, length: 1.1, gain: 0.16, soft: 700, attack: 0.04, curve: 1.5 },
      { wave: 'triangle', from: A / 2, at: 0.33, length: 1.1, gain: 0.1, soft: 700, attack: 0.04, curve: 1.5 },
      ...particles(12, 2200, 5200, 0.4, 1.4, 0.1, 0.33),
    ],
  },
} satisfies Record<string, RunnerSound>;
