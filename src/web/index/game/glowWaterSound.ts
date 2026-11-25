import { A, B, BARS, bass, D, E, each, G, HELD, pad, pulse, walk } from './levelSound';
import { note, particles, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.5;
const FIREFLIES = 22;
const DRIPS = 11;
const HIGH = [A * 2, B * 2, D * 4, E * 4, G * 4, A * 4];

/** A high note that blinks five times a second as it fades, at a scattered moment and pitch. */
const firefly = (i: number): Voice => ({
  wave: 'sine',
  from: HIGH[Math.floor(scatter(i) * HIGH.length)] ?? A * 2,
  at: (i * BARS) / FIREFLIES + scatter(i + 7) * 0.5,
  length: 1.1,
  gain: 0.014 + scatter(i + 3) * 0.012,
  attack: 0.05,
  curve: 2.5,
  flutter: 5,
});

/** A drop of water: a very short note that bends upward, at a scattered moment and height. */
const drip = (i: number): Voice => {
  const from = 700 + scatter(i + 20) * 500;
  return {
    wave: 'sine',
    from,
    to: from * 1.7,
    at: (i * BARS) / DRIPS + scatter(i + 31) * 0.9,
    length: 0.05,
    gain: 0.02 + scatter(i + 13) * 0.015,
    attack: 0.003,
    curve: 2,
  };
};

/** A bud sounds one of eight scale steps, scattered by where it comes in the year. */
export const budPitch = (bud: number) => note(5 + Math.floor(scatter(bud) * 8)) / note(5);

export const GLOW_WATER_SOUNDS = {
  ambient: {
    label: 'Glow water ambient',
    volume: 0.65,
    loop: true,
    seconds: BARS,
    rate: 16000,
    fade: 1.5,
    echo: { every: 0.375, keep: 0.32 },
    voices: [
      { wave: 'sine', from: 220, gain: 0.04, flutter: 0.0625, ...HELD },
      { wave: 'sine', from: 146.875, gain: 0.08, flutter: 0.125, ...HELD },
      { wave: 'triangle', from: 73.4375, gain: 0.06, soft: 300, flutter: 0.0625, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.05, soft: 700, flutter: 0.125, ...HELD },
      { wave: 'sine', from: 880, gain: 0.01, flutter: 4, ...HELD },
      { wave: 'sine', from: 1174.625, gain: 0.006, flutter: 3, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.07, soft: 420, flutter: 0.1875, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.014, soft: 1800, flutter: 0.5, ...HELD },
      { wave: 'noise', from: 7000, gain: 0.02, soft: 1100, flutter: 0.3125, ...HELD },
      ...particles(20, 4300, 4700, 15.4, 1, 0.006),
      ...pulse(BEAT),
      ...bass(D / 2, 0),
      ...bass(G / 4, 4),
      ...bass(A / 4, 8),
      ...bass(D / 2, 12),
      ...pad(D / 2, 0, 0.05),
      ...pad(G / 4, 4, 0.05),
      ...pad(A / 4, 8, 0.05),
      ...pad(D / 2, 12, 0.05),
      ...pad(D, 0, 0.06),
      ...pad(A, 0, 0.05),
      ...pad(B, 0, 0.03),
      ...pad(G / 2, 4, 0.06),
      ...pad(B / 2, 4, 0.05),
      ...pad(E, 4, 0.03),
      ...pad(A / 2, 8, 0.06),
      ...pad(E, 8, 0.05),
      ...pad(B, 8, 0.03),
      ...pad(D, 12, 0.06),
      ...pad(A, 12, 0.05),
      ...pad(D * 2, 12, 0.03),
      ...walk([D, A, B, D * 2, A, B, D * 2, E * 2, D, A, B, D * 2, E * 2, D * 2, B, A], 0, BEAT / 2),
      ...walk([G / 2, D, E, G, D, E, G, B, G / 2, D, E, G, B, G, E, D], 4, BEAT / 2),
      ...walk([A / 2, E, A, B, E, A, B, E * 2, A / 2, E, A, B, E * 2, B, A, E], 8, BEAT / 2),
      ...walk([D, A, D * 2, E * 2, A, D * 2, E * 2, A * 2, D, A, D * 2, E * 2, A * 2, E * 2, D * 2, A], 12, BEAT / 2),
      ...each(FIREFLIES, firefly),
      ...each(DRIPS, drip),
    ],
  },
  bud: {
    label: 'A bud lights',
    volume: 0.22,
    voices: [
      { wave: 'sine', from: note(5), length: 0.22, gain: 0.4, attack: 0.008, curve: 2.5 },
      { wave: 'sine', from: note(5) * 2, length: 0.12, gain: 0.12, attack: 0.008, curve: 2.5 },
    ],
  },
  lit: {
    label: 'Glow water lit',
    volume: 0.5,
    echo: { every: 0.09, keep: 0.3 },
    voices: [
      { wave: 'noise', from: 500, to: 5000, length: 0.5, gain: 0.26, soft: 3000, attack: 0.3, curve: 1 },
      { wave: 'sine', from: D, length: 1.9, gain: 0.16, attack: 0.15, curve: 1.5 },
      { wave: 'sine', from: A, length: 1.9, gain: 0.14, attack: 0.15, curve: 1.5 },
      { wave: 'sine', from: D * 2, length: 1.9, gain: 0.12, attack: 0.15, curve: 1.5 },
      { wave: 'triangle', from: D / 2, length: 1.9, gain: 0.12, soft: 600, attack: 0.2, curve: 1.5 },
      ...particles(26, 1800, 6000, 1.5, 1.3, 0.1, 0.1),
    ],
  },
} satisfies Record<string, RunnerSound>;
