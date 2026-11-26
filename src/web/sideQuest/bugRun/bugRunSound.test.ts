import { describe, expect, it } from 'vitest';
import { RUNNER_SOUNDS, type RunnerSound, stepPitch } from '../../index/game/runnerSound';
import { expectPlayable, expectSeamlessLoop } from '../../testing/sounds';
import { BUG_RUN_SOUNDS, chainPitch, heard, seen, swarmShare } from './bugRunSound';
import { createWorld, type Held, pressJump, STEP, stepWorld, TUNING } from './world';

const SOUNDS: [string, RunnerSound][] = Object.entries(BUG_RUN_SOUNDS);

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
  it.each(SOUNDS.filter(([, sound]) => !sound.loop))('%s is audible, never clips and ends in silence', (_, sound) =>
    expectPlayable(sound),
  );

  it.each(SOUNDS.filter(([, sound]) => sound.loop))(
    'loops %s on the track’s beat, audible, never clipping, its last sample meeting its first',
    (_, sound) => {
      expect(sound.grid).toBe(BUG_RUN_SOUNDS.track.grid);
      expectSeamlessLoop(sound);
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

  it('sounds the first dot on the home note, each after it a step higher, and the sixth on the home note again', () => {
    const pitchOf = (taken: number) => {
      const world = createWorld(7, TUNING);
      world.dotsTaken = taken;
      world.events.push({ kind: 'dot', x: 0, y: 0, points: TUNING.dotPoints });
      return heard(world, seen(world)).find(({ sound }) => sound === BUG_RUN_SOUNDS.dot)?.pitch;
    };

    expect([1, 2, 6].map(pitchOf)).toEqual([1, stepPitch(1), 1]);
  });

  it('raises the squashes with the chain, six steps at most', () => {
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
