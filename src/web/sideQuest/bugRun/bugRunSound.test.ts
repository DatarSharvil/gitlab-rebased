import { describe, expect, it } from 'vitest';
import { RUNNER_SOUNDS, renderSound } from '../../index/game/runnerSound';
import { BUG_RUN_SOUNDS, chainPitch, dotPitch, heard, seen, swarmShare } from './bugRunSound';
import { createWorld, type Held, pressJump, STEP, stepWorld, TUNING } from './world';

const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

const NOBODY: Held = { left: false, right: false, jump: false };

const listened = (seconds: number, held: (t: number) => Held, jumpAt: number[] = []) => {
  const world = createWorld(7, TUNING);
  const labels: string[] = [];
  let was = seen(world);
  for (let t = 0; t < seconds && !world.ended; t += STEP) {
    if (jumpAt.some((at) => Math.abs(at - t) < STEP / 2)) pressJump(world);
    stepWorld(world, STEP, held(t));
    for (const { sound } of heard(world, was)) labels.push(sound.label);
    was = seen(world);
    world.events.length = 0;
  }
  return labels;
};

describe('the sounds of Bug run', () => {
  it.each([
    ['track', 16],
    ['swarm', 3.2],
  ] as const)('loops %s every %f seconds on one beat, its last sample meeting its first', (name, seconds) => {
    const sound = BUG_RUN_SOUNDS[name];
    const rate = 'rate' in sound ? sound.rate : 44100;
    const samples = renderSound(sound, rate);

    expect(samples.length).toBe(Math.ceil(seconds * rate - 1e-6));
    expect(sound.grid).toBe(BUG_RUN_SOUNDS.track.grid);
    expect(peakOf(samples)).toBeGreaterThan(0.1);
    expect(peakOf(samples)).toBeLessThanOrEqual(1);
    expect(Math.abs((samples[0] ?? 0) - (samples.at(-1) ?? 1))).toBeLessThan(0.001);
  });

  it.each(['dot', 'squash', 'warning', 'zap', 'hit', 'over', 'best', 'begin', 'paused', 'resumed'] as const)(
    '%s is audible, never clips and ends in silence',
    (name) => {
      const samples = renderSound(BUG_RUN_SOUNDS[name], 44100);

      expect(peakOf(samples)).toBeGreaterThan(0.3);
      expect(peakOf(samples)).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1) ?? 1)).toBeLessThan(0.001);
    },
  );

  it('hears a jump, a second jump in the air and a landing, in that order, and nothing while the runner stands', () => {
    expect(listened(0.5, () => NOBODY)).toEqual([]);
    expect(listened(1.6, () => NOBODY, [0.1, 0.4]).filter((label) => label !== 'A bug is coming')).toEqual([
      RUNNER_SOUNDS.jump.label,
      RUNNER_SOUNDS.doubleJump.label,
      RUNNER_SOUNDS.land.label,
    ]);
  });

  it('hears a step for each stride of a run along the ground', () => {
    const steps = listened(1.2, () => ({ ...NOBODY, right: true })).filter(
      (label) => label === RUNNER_SOUNDS.step.label,
    );

    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.length).toBeLessThanOrEqual(4);
  });

  it('hears a warning before the first bug arrives', () => {
    expect(listened(3, () => NOBODY)).toContain(BUG_RUN_SOUNDS.warning.label);
  });

  it('raises the dots through five steps and the squashes with the chain, six steps at most', () => {
    expect(dotPitch(1)).toBe(1);
    expect(dotPitch(6)).toBe(1);
    expect(dotPitch(3)).toBeGreaterThan(dotPitch(2));
    expect(chainPitch(1)).toBe(1);
    expect(chainPitch(3)).toBeGreaterThan(chainPitch(2));
    expect(chainPitch(40)).toBe(chainPitch(6));
  });

  it('plays none of the swarm with no bugs and all of it with as many as the world allows', () => {
    const bug = {} as never;

    expect(swarmShare({ bugs: [], tuning: TUNING })).toBe(0);
    expect(swarmShare({ bugs: Array.from({ length: TUNING.bugCap }, () => bug), tuning: TUNING })).toBe(1);
    expect(swarmShare({ bugs: Array.from({ length: 5 }, () => bug), tuning: TUNING })).toBe(0.5);
  });
});
