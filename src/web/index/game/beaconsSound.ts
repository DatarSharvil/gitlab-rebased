import { A, B, BARS, bass, D, drum, E, each, G, HELD, horn, paced, pad, walk } from './levelSound';
import { note, type RunnerSound, scatter, type Voice } from './runnerSound';

const BEAT = 0.5;

const SECONDS = Array.from({ length: BARS }, (_, i) => i);

const drums: Voice[] = [
  ...SECONDS.flatMap((at) => drum(at, 0.2)),
  ...SECONDS.map(
    (at): Voice => ({
      wave: 'noise',
      from: 2400,
      to: 1300,
      at: at + BEAT,
      length: 0.06,
      gain: 0.035,
      bits: 3,
      curve: 2.4,
    }),
  ),
  ...each(
    BARS * 4,
    (i): Voice => ({
      wave: 'noise',
      from: 6500,
      at: i * (BEAT / 2),
      length: 0.025,
      gain: i % 2 ? 0.014 : 0.007,
      soft: 6000,
      curve: 3,
    }),
  ),
  ...SECONDS.filter((at) => at % 2).flatMap((at) => [...drum(at + 0.5, 0.09), ...drum(at + 0.75, 0.12)]),
];

/** One snap of burning wood, at a scattered moment, pitch and strength. */
const crackle = (i: number, within: number, at: number, gain: number): Voice => ({
  wave: 'noise',
  from: 1800 + scatter(i + 3) * 3200,
  at: at + scatter(i + 11) * within,
  length: 0.008 + scatter(i + 5) * 0.022,
  gain: gain * (0.4 + scatter(i + 7) * 0.6),
  bits: 3,
  curve: 2.5,
});

/** A fire taking: air rushing in, a roar that hangs for `roar` seconds, a drum under it and wood snapping. */
const blaze = (roar: number, crackles: number, boom: number): Voice[] => [
  { wave: 'noise', from: 300, to: 5200, length: 0.7, gain: 0.42, soft: 3200, attack: 0.3, curve: 0.9 },
  { wave: 'noise', from: 7000, at: 0.25, length: roar, gain: 0.34, soft: 420, attack: 0.25, curve: 1.3 },
  { wave: 'noise', from: 7000, at: 0.3, length: roar * 0.7, gain: 0.09, soft: 1600, attack: 0.2, curve: 1.6 },
  ...drum(0.3, boom),
  ...each(crackles, (i) => crackle(i + 200, roar * 0.85, 0.3, 0.2)),
];

/** A low note on every half second of a chord, every other one an octave up, so the bass walks on the spot. */
const stride = (from: number, at: number): Voice[] =>
  each(8, (i) => ({
    wave: 'triangle',
    from: i % 2 ? from * 2 : from,
    at: at + i * BEAT,
    length: 0.3,
    gain: i % 2 ? 0.04 : 0.055,
    soft: 700,
    attack: 0.006,
    curve: 2,
  }));

/** Each beacon calls a scale step above the one before it. */
export const beaconPitch = (beacon: number) => note(Math.max(0, beacon) % 10) / note(0);

const TEMPO = 130;

export const BEACONS_SOUNDS = {
  ambient: paced(
    {
      label: 'Beacons ambient',
      volume: 0.7,
      loop: true,
      seconds: BARS,
      rate: 16000,
      fade: 1.5,
      echo: { every: 0.375, keep: 0.28 },
      voices: [
        { wave: 'sine', from: 146.875, gain: 0.07, flutter: 0.125, ...HELD },
        { wave: 'sine', from: 220, gain: 0.05, flutter: 0.0625, ...HELD },
        { wave: 'noise', from: 7000, gain: 0.004, soft: 1400, ...HELD },
        ...drums,
        ...stride(D / 2, 0),
        ...stride(G / 4, 4),
        ...stride(E / 2, 8),
        ...stride(A / 4, 12),
        ...bass(D / 2, 0),
        ...bass(G / 4, 4),
        ...bass(E / 2, 8),
        ...bass(A / 4, 12),
        ...pad(D / 2, 0, 0.05),
        ...pad(D, 0, 0.06),
        ...pad(A, 0, 0.05),
        ...pad(G / 2, 4, 0.06),
        ...pad(B / 2, 4, 0.05),
        ...pad(D * 2, 4, 0.03),
        ...pad(E / 2, 8, 0.06),
        ...pad(G / 2, 8, 0.05),
        ...pad(B, 8, 0.03),
        ...pad(A / 2, 12, 0.06),
        ...pad(E, 12, 0.05),
        ...pad(B, 12, 0.03),
        ...walk([D, A, D * 2, E * 2, A, D * 2, E * 2, A * 2, D, A, D * 2, E * 2, A * 2, E * 2, D * 2, A], 0, BEAT / 2),
        ...walk([G / 2, D, G, B, D, G, B, D * 2, G / 2, D, G, B, D * 2, B, G, D], 4, BEAT / 2),
        ...walk([E / 2, B / 2, E, G, B / 2, E, G, B, E / 2, B / 2, E, G, B, G, E, B / 2], 8, BEAT / 2),
        ...walk([A / 2, E, A, B, E, A, B, E * 2, A / 2, E, A, B, E * 2, B, A, E], 12, BEAT / 2),
        ...horn(A, 0.5),
        ...horn(D * 2, 1.5, 1.8),
        ...horn(B, 4.5),
        ...horn(D * 2, 5.5, 1.8),
        ...horn(B, 8.5),
        ...horn(E * 2, 9.5, 1.8),
        ...horn(A, 12.5),
        ...horn(E * 2, 13.5),
        ...horn(D * 2, 14.5, 1.3),
      ],
    },
    TEMPO,
  ),
  flames: {
    label: 'Beacons burning',
    volume: 0.7,
    loop: true,
    seconds: 4,
    fade: 0.6,
    voices: [
      { wave: 'noise', from: 7000, length: 4, gain: 0.05, soft: 320, attack: 0, curve: 0 },
      ...each(54, (i) => ({ ...crackle(i, 3.95, 0, 0.14), soft: 3500 })),
    ],
  },
  beacon: {
    label: 'A beacon lights',
    volume: 0.55,
    echo: { every: 0.16, keep: 0.4, times: 4 },
    voices: [...blaze(1.3, 22, 0.42), ...horn(note(0), 0.32, 0.5, 0.2), ...horn(note(3), 0.6, 0.9, 0.22)],
  },
  greatBeacon: {
    label: 'The greatest beacon lights',
    volume: 0.62,
    echo: { every: 0.16, keep: 0.42, times: 5 },
    voices: [
      ...blaze(2.4, 46, 0.5),
      ...drum(0.62, 0.36),
      ...horn(note(0), 0.32, 0.5, 0.16),
      ...horn(note(3), 0.6, 0.5, 0.17),
      ...horn(note(5), 0.88, 1.5, 0.18),
      ...horn(note(3), 0.88, 1.5, 0.1),
      ...horn(note(0) / 2, 0.88, 1.5, 0.12),
    ],
  },
  lit: {
    label: 'Every beacon is lit',
    volume: 0.5,
    echo: { every: 0.16, keep: 0.4, times: 4 },
    voices: [
      ...drum(0, 0.4),
      ...drum(0.25, 0.3),
      ...[D / 2, A / 2, D, A].flatMap((from, i) => horn(from, 0.3 + i * 0.06, 1.3, 0.11)),
    ],
  },
} satisfies Record<string, RunnerSound>;
