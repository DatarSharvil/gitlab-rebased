import { A, B, BARS, D, E, far, G, HELD, pad } from './levelSound';
import { particles, pon, type RunnerSound } from './runnerSound';

export const BOOT_SOUNDS = {
  ambient: {
    label: 'Boot ambient',
    volume: 0.5,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    voices: [
      { wave: 'sine', from: 73.4375, gain: 0.17, flutter: 0.125, ...HELD },
      { wave: 'triangle', from: 146.875, gain: 0.07, soft: 500, flutter: 0.0625, ...HELD },
      { wave: 'sine', from: 110, gain: 0.1, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 300, gain: 0.1, soft: 350, flutter: 0.125, ...HELD },
      { wave: 'noise', from: 5000, gain: 0.012, soft: 3000, ...HELD },
      ...pad(D, 0, 0.07),
      ...pad(A, 0, 0.05),
      ...pad(G / 2, 4, 0.07),
      ...pad(B / 2, 4, 0.05),
      ...pad(B / 2, 8, 0.07),
      ...pad(D, 8, 0.05),
      ...pad(A / 2, 12, 0.07),
      ...pad(E, 12, 0.05),
      far(A * 2, 2.5),
      far(B * 2, 6.5),
      far(D * 4, 10.5),
      far(E * 4, 14),
    ],
  },
  terminal: {
    label: 'Terminal boots',
    volume: 0.5,
    echo: { every: 0.07, keep: 0.25 },
    voices: [
      { wave: 'square', from: D / 2, to: D * 2, steps: 8, length: 0.5, gain: 0.2, soft: 1800, bits: 3, curve: 0.8 },
      { wave: 'noise', from: 300, to: 3200, length: 0.6, gain: 0.3, soft: 2200, attack: 0.3, curve: 1 },
      pon(D / 2, 0.52, 0.12, 0.5),
      ...particles(8, 2500, 5000, 0.2, 1.5, 0.1, 0.52),
    ],
  },
} satisfies Record<string, RunnerSound>;
