import { RUN_SPEED, STRIDE } from '../../index/game/engine';
import { A, B, BARS, D, drum, E, each, G, synth } from '../../index/game/levelSound';
import { note, RUNNER_SOUNDS, type RunnerSound, scatter, type Voice } from '../../index/game/runnerSound';
import type { World } from './world';

const BEAT = 0.4;
const CHORD = BEAT * 8;
const BEATS = BARS / BEAT;

const count = (length: number) => Array.from({ length }, (_, i) => i);

/** A rough low note on every half beat of a chord, the octave on the off ones: the side quest never stands still. */
const chase = (root: number, at: number): Voice[] =>
  each(16, (i) => ({
    wave: 'square',
    from: i % 2 ? root * 2 : root,
    at: at + i * (BEAT / 2),
    length: 0.13,
    gain: i % 4 ? 0.05 : 0.075,
    soft: 800,
    bits: 3,
    attack: 0.004,
    curve: 1.5,
  }));

/** A coarse riff off the beat, four notes a bar and a turn at the end of it. */
const riff = (notes: [number, number, number], at: number): Voice[] =>
  [
    [0, 0],
    [1.5, 1],
    [3, 0],
    [4, 2],
    [5.5, 1],
    [7, 0],
    [7.5, 1],
  ].map(([beat = 0, which = 0]) => ({
    wave: 'pulse',
    from: notes[which] ?? notes[0],
    at: at + beat * BEAT,
    length: 0.17,
    gain: 0.036,
    soft: 1900,
    bits: 3,
    attack: 0.004,
    curve: 1.5,
  }));

const drums: Voice[] = [
  ...count(BEATS).flatMap((i) => drum(i * BEAT, 0.18)),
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
    BEATS * 2,
    (i): Voice => ({
      wave: 'noise',
      from: 6000,
      at: i * (BEAT / 2),
      length: 0.02,
      gain: i % 2 ? 0.016 : 0.008,
      bits: 3,
      curve: 3,
    }),
  ),
];

/** Bugs skittering: quick coarse ticks on most of the sixteenths, never the same two beats running. */
const skitter: Voice[] = count(32)
  .filter((i) => scatter(i + 5) > 0.3)
  .map((i) => ({
    wave: 'noise' as const,
    from: 3000 + scatter(i + 2) * 2600,
    at: i * (BEAT / 4),
    length: 0.02,
    gain: 0.05,
    bits: 3,
    soft: 4200,
    curve: 2.4,
  }));

const tick = (at: number, gain: number): Voice => ({
  wave: 'noise',
  from: 3600,
  to: 2000,
  at,
  length: 0.012,
  gain,
  bits: 3,
  curve: 3,
});

export const BUG_RUN_SOUNDS = {
  track: {
    label: 'Bug run',
    volume: 0.9,
    loop: true,
    seconds: BARS,
    rate: 16000,
    grid: BEAT,
    fade: 0.8,
    echo: { every: BEAT * 0.75, keep: 0.2 },
    voices: [
      { wave: 'square', from: 82.375, length: BARS, gain: 0.03, soft: 350, bits: 2, attack: 0, curve: 0, flutter: 2.5 },
      ...drums,
      ...[E / 2, G / 2, A / 2, E / 2, D / 2].flatMap((root, i) => chase(root / 2, i * CHORD)),
      ...riff([E, G, B], 0),
      ...riff([G, B, D * 2], CHORD),
      ...riff([A, B, E * 2], CHORD * 2),
      ...riff([E, G, B], CHORD * 3),
      ...riff([D, A, B], CHORD * 4),
      ...[E / 2, G / 2, A / 2, E / 2, D / 2].flatMap((root, i) => synth(root, i * CHORD, CHORD, 0.014, 1200, 0.3)),
    ],
  },
  swarm: {
    label: 'The swarm',
    volume: 0.5,
    trim: 5,
    loop: true,
    seconds: CHORD,
    grid: BEAT,
    fade: 0.4,
    voices: [
      ...skitter,
      ...each(
        8,
        (i): Voice => ({
          wave: 'square',
          from: i % 2 ? 330 : 247,
          at: i * BEAT,
          length: 0.06,
          gain: 0.035,
          soft: 1500,
          bits: 2,
          curve: 2,
        }),
      ),
    ],
  },
  dot: {
    label: 'A dot',
    volume: 0.4,
    voices: [
      { wave: 'pulse', from: note(5), length: 0.06, gain: 0.4, soft: 2400, bits: 3, attack: 0.003, curve: 2 },
      { wave: 'pulse', from: note(5) * 1.5, at: 0.05, length: 0.12, gain: 0.4, soft: 2400, bits: 3, attack: 0.003 },
      { wave: 'sine', from: note(5) / 2, length: 0.14, gain: 0.25, attack: 0.004, curve: 2 },
    ],
  },
  squash: {
    label: 'A bug squashed',
    volume: 0.45,
    voices: [
      { wave: 'sine', from: 170, to: 70, length: 0.09, gain: 0.55, curve: 2.2 },
      { wave: 'noise', from: 2800, to: 600, length: 0.09, gain: 0.45, bits: 3, curve: 2 },
      { wave: 'square', from: note(0), to: note(0) / 2, length: 0.1, gain: 0.3, soft: 1500, bits: 2, curve: 1.6 },
      { wave: 'noise', from: 5000, to: 2000, at: 0.03, length: 0.05, gain: 0.2, bits: 3, curve: 2.4 },
    ],
  },
  warning: {
    label: 'A bug is coming',
    volume: 0.35,
    trim: 2.2,
    voices: [0, 0.09].map(
      (at): Voice => ({
        wave: 'square',
        from: 196,
        at,
        length: 0.05,
        gain: 0.45,
        soft: 1100,
        bits: 2,
        attack: 0.003,
        curve: 1.4,
      }),
    ),
  },
  zap: {
    label: 'A shooter fires',
    volume: 0.4,
    voices: [
      { wave: 'square', from: 880, to: 260, length: 0.13, gain: 0.4, soft: 2600, bits: 2, attack: 0.003, curve: 1.4 },
      { wave: 'noise', from: 4000, to: 1500, length: 0.06, gain: 0.25, bits: 3, curve: 2 },
    ],
  },
  hit: {
    label: 'The runner is hit',
    volume: 0.6,
    trim: 0.75,
    echo: { every: 0.11, keep: 0.35, times: 4 },
    voices: [
      { wave: 'noise', from: 5000, to: 300, length: 0.45, gain: 0.5, bits: 3, attack: 0.003, curve: 1.4 },
      { wave: 'square', from: 420, to: 55, steps: 9, length: 0.55, gain: 0.34, soft: 1700, bits: 2, curve: 1 },
      { wave: 'sine', from: 150, to: 45, length: 0.4, gain: 0.5, curve: 1.6 },
    ],
  },
  over: {
    label: 'Round over',
    volume: 0.5,
    trim: 2.4,
    echo: { every: 0.14, keep: 0.3 },
    voices: [
      ...synth(B / 2, 0, 0.2, 0.11, 1700, 0.01),
      ...synth(G / 2, 0.18, 0.2, 0.11, 1700, 0.01),
      ...synth(E / 2, 0.36, 1, 0.12, 1400, 0.01),
    ],
  },
  best: {
    label: 'A new best',
    volume: 0.6,
    echo: { every: 0.14, keep: 0.4, times: 5 },
    voices: [
      ...drum(0, 0.4),
      ...synth(E, 0, 0.15, 0.1, 2600, 0.004),
      ...synth(G, 0.12, 0.15, 0.1, 2600, 0.004),
      ...synth(B, 0.24, 0.15, 0.1, 2600, 0.004),
      ...synth(E * 2, 0.36, 1.4, 0.11, 2600, 0.004),
      ...[E / 2, B / 2, E].flatMap((from) => synth(from, 0.36, 1.6, 0.05, 1600, 0.05)),
    ],
  },
  begin: {
    label: 'A round begins',
    volume: 0.45,
    voices: [
      ...synth(E, 0, 0.1, 0.16, 2400, 0.004),
      ...synth(B, 0.08, 0.26, 0.16, 2400, 0.004),
      { wave: 'sine', from: 140, to: 70, length: 0.1, gain: 0.4, curve: 2 },
    ],
  },
  paused: {
    label: 'Paused',
    volume: 0.35,
    voices: [tick(0, 0.4), { wave: 'sine', from: 330, to: 220, length: 0.09, gain: 0.4, attack: 0.004, curve: 2 }],
  },
  resumed: {
    label: 'Resumed',
    volume: 0.35,
    voices: [tick(0, 0.4), { wave: 'sine', from: 220, to: 330, length: 0.09, gain: 0.4, attack: 0.004, curve: 2 }],
  },
} satisfies Record<string, RunnerSound>;

/** A dot sounds one of five scale steps, climbing with each one taken. */
export const dotPitch = (taken: number) => note(Math.max(0, taken - 1) % 5) / note(0);

/** A squash sounds higher for each bug stomped without touching the ground between, six steps at most. */
export const chainPitch = (chain: number) => note(Math.min(5, Math.max(0, chain - 1))) / note(0);

/** How much of the swarm plays: none with no bugs, all of it with the most the world allows. */
export const swarmShare = (world: Pick<World, 'bugs' | 'tuning'>) =>
  Math.round(Math.min(1, world.bugs.length / Math.max(1, world.tuning.bugCap)) * 10) / 10;

export interface Seen {
  vy: number;
  air: boolean;
  stride: number;
  warnings: number;
  beams: number;
}

export const seen = ({ runner, warnings, beams }: World): Seen => ({
  vy: runner.vy,
  air: runner.air,
  stride: Math.floor(runner.walk / STRIDE),
  warnings: warnings.length,
  beams: beams.length,
});

export interface Heard {
  sound: RunnerSound;
  pitch: number;
}

/** What one step of the world sounds like, from the events it left and how it differs from the step before. */
export const heard = (world: World, was: Seen): Heard[] => {
  const all: Heard[] = [];
  const say = (sound: RunnerSound, pitch = 1) => all.push({ sound, pitch });
  const now = seen(world);
  let bounced = false;
  for (const event of world.events) {
    if (event.kind === 'dot') say(BUG_RUN_SOUNDS.dot, dotPitch(world.dotsTaken));
    else if (event.kind === 'squash') {
      say(BUG_RUN_SOUNDS.squash, chainPitch(world.runner.chain));
      bounced = true;
    } else if (event.kind === 'double-jump') {
      say(RUNNER_SOUNDS.doubleJump);
      bounced = true;
    } else say(BUG_RUN_SOUNDS.hit);
  }
  if (world.ended) return all;
  if (!bounced && now.vy < 0 && was.vy >= 0) say(RUNNER_SOUNDS.jump);
  if (was.air && !now.air) say(RUNNER_SOUNDS.land);
  if (!now.air && now.stride !== was.stride && Math.abs(world.runner.vx) > RUN_SPEED * 0.6) say(RUNNER_SOUNDS.step);
  if (now.warnings > was.warnings) say(BUG_RUN_SOUNDS.warning);
  if (now.beams > was.beams) say(BUG_RUN_SOUNDS.zap);
  return all;
};
