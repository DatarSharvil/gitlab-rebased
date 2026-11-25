import { A, B, BARS, D, E, far, G, HELD, pad, walk } from './levelSound';
import { particles, type RunnerSound } from './runnerSound';

const BEAT = 0.5;

export const FIRST_COMMIT_SOUNDS = {
  ambient: {
    label: 'First commit ambient',
    volume: 0.62,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    voices: [
      { wave: 'sine', from: 146.875, gain: 0.12, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 220, gain: 0.08, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.09, soft: 420, flutter: 0.1875, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.03, soft: 1100, flutter: 0.3125, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.012, soft: 2600, flutter: 0.0625, ...HELD },
      ...particles(26, 4300, 4700, 15.4, 1, 0.008),
      ...pad(G / 2, 0, 0.08),
      ...pad(D, 0, 0.06),
      ...pad(B, 0, 0.03),
      ...pad(D, 4, 0.08),
      ...pad(A, 4, 0.06),
      ...pad(E * 2, 4, 0.025),
      ...pad(B / 2, 8, 0.08),
      ...pad(D * 2, 8, 0.045),
      ...pad(A / 2, 12, 0.08),
      ...pad(E, 12, 0.06),
      ...pad(A, 12, 0.03),
      ...walk([G, D * 2, G * 2, D * 2, B, D * 2, G * 2, D * 2], 0, BEAT),
      ...walk([A, D * 2, E * 2, D * 2, A, D * 2, A * 2, D * 2], 4, BEAT),
      ...walk([B, D * 2, E * 2, D * 2, B, D * 2, B * 2, D * 2], 8, BEAT),
      ...walk([A, E * 2, A * 2, E * 2, B, E * 2, A * 2, E * 2], 12, BEAT),
      far(A * 2, 1, 0.03),
      far(B * 2, 3, 0.03),
      far(D * 4, 5, 0.03),
      far(E * 4, 7.5, 0.028),
      far(D * 4, 10, 0.03),
      far(B * 2, 12.5, 0.03),
    ],
  },
  traced: {
    label: 'First signal traced',
    volume: 0.5,
    echo: { every: 0.09, keep: 0.3 },
    voices: [
      { wave: 'noise', from: 500, to: 5000, length: 0.5, gain: 0.3, soft: 3000, attack: 0.3, curve: 1 },
      { wave: 'sine', from: D, to: D * 2, steps: 4, length: 0.45, gain: 0.25, attack: 0.02, curve: 1 },
      { wave: 'square', from: D / 2, to: D, steps: 4, length: 0.45, gain: 0.1, soft: 1400, bits: 3, curve: 1 },
      { wave: 'noise', from: 2600, to: 900, at: 0.45, length: 0.3, gain: 0.22, bits: 3, attack: 0.01, curve: 1.6 },
      { wave: 'noise', from: 7000, at: 0.45, length: 0.4, gain: 0.5, soft: 500, attack: 0.05, curve: 1.5 },
      { wave: 'triangle', from: D / 2, at: 0.45, length: 0.7, gain: 0.14, soft: 700, attack: 0.05, curve: 1.5 },
      ...particles(12, 2200, 5200, 0.4, 1.4, 0.1, 0.45),
    ],
  },
} satisfies Record<string, RunnerSound>;
