import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { rng } from '~/shared/seededRandom';
import {
  advance,
  BUILD_TAG,
  type Bug,
  bugTarget,
  createWorld,
  type Ending,
  GROUND,
  type Held,
  type Log,
  packLog,
  pressDrop,
  pressJump,
  replay,
  STEP,
  stepWorld,
  TUNING,
  unpackLog,
  W,
  type World,
} from './world';

const STILL = { left: false, right: false, jump: false };
const RIGHT = { ...STILL, right: true };

const quiet = (seed = 1): World =>
  createWorld(seed, {
    ...TUNING,
    bugsAtStart: 0,
    bugCap: 0,
    dotMax: 0,
    shooterFirstShotMin: 99,
    shooterFirstShotMax: 99,
  });

const crawlerAt = (x: number, y: number): Bug => ({
  kind: 'crawler',
  x,
  y,
  vx: 0,
  vy: 0,
  air: false,
  face: 1,
  speed: 0,
  walk: 0,
  hopIn: 99,
  shotIn: 99,
  charge: 0,
  leaving: false,
  squashed: false,
});

describe('a bug the runner touches', () => {
  it('is squashed for its points when the runner falls onto it, and the runner bounces', () => {
    const world = quiet();
    world.bugs.push(crawlerAt(W / 2, GROUND.y));
    Object.assign(world.runner, { y: GROUND.y - 4, vy: 60, air: true, jumps: 1 });
    stepWorld(world, 1 / 120, STILL);
    expect(world.ended).toBeNull();
    expect(world.bugs).toHaveLength(0);
    expect(world.score).toBe(TUNING.crawlerPoints);
    expect(world.runner.vy).toBeLessThan(0);
  });

  it('ends the round when the runner walks into it', () => {
    const world = quiet();
    world.bugs.push(crawlerAt(W / 2 + 8, GROUND.y));
    stepWorld(world, 1 / 120, STILL);
    expect(world.ended).toBe('crawler');
  });

  it('ends the round when a beam reaches the runner', () => {
    const world = quiet();
    world.beams.push({ x: W / 2 + 2, y: GROUND.y - 3, vx: -150 });
    stepWorld(world, 1 / 120, STILL);
    expect(world.ended).toBe('beam');
  });
});

describe('the screen edge', () => {
  it('lets the runner off one side and back on at the other', () => {
    const world = quiet();
    world.runner.x = W - 2;
    advance(world, 0.5, RIGHT);
    expect(world.runner.x).toBeGreaterThan(0);
    expect(world.runner.x).toBeLessThan(W / 4);
    expect(world.ended).toBeNull();
  });
});

describe('spawning', () => {
  it('never has more bugs, falling or warned of, than the cap', () => {
    const world = createWorld(7, { ...TUNING, bugCap: 4, secondsPerExtraBug: 0.5 });
    for (let s = 0; s < 30 && !world.ended; s += 0.25) {
      advance(world, 0.25, STILL);
      expect(world.bugs.length + world.warnings.length).toBeLessThanOrEqual(4);
    }
    expect(bugTarget(world)).toBe(4);
  });

  it('keeps at most the cap of dots out at once', () => {
    const world = createWorld(5, { ...TUNING, bugsAtStart: 0, bugCap: 0, dotEveryMin: 0.05, dotEveryMax: 0.05 });
    world.runner.y = -1000;
    world.runner.air = false;
    for (let s = 0; s < 5; s += 0.1) {
      stepWorld(world, 0.1, STILL);
      expect(world.dots.length).toBeLessThanOrEqual(TUNING.dotMax);
    }
    expect(world.dots).toHaveLength(TUNING.dotMax);
  });
});

interface Played {
  world: World;
  tapped: boolean;
  dropped: boolean;
  glided: boolean;
  chained: boolean;
}

const play = (seed: number): Played => {
  const world = createWorld(seed);
  const choose = rng(seed ^ 0x6a09e667);
  const held: Held = { ...STILL };
  const seen = { tapped: false, dropped: false, glided: false, chained: false };
  let steerFor = 0;
  let jumpFor = 0;
  for (let step = 0; !world.ended && step < 120 * 600; step++) {
    const ch = world.runner;
    if (steerFor-- <= 0) {
      const way = choose();
      held.left = way < 0.35;
      held.right = way > 0.65;
      steerFor = 20 + Math.floor(choose() * 80);
    }
    const below = world.bugs.find((b) => ch.air && ch.vy > 0 && b.y > ch.y && Math.abs(b.x - ch.x) < 60);
    if (below) {
      held.left = below.x < ch.x;
      held.right = below.x > ch.x;
    }
    if (!held.jump && choose() < 1 / 30) {
      pressJump(world);
      jumpFor = choose() < 1 / 3 ? 0 : 1 + Math.floor(choose() * 90);
      seen.tapped ||= jumpFor === 0;
    }
    held.jump = jumpFor-- > 0;
    if (choose() < 1 / 60) {
      pressDrop(world);
      seen.dropped ||= ch.through !== null;
    }
    stepWorld(world, STEP, held);
    seen.glided ||= ch.glide;
    seen.chained ||= ch.chain >= 2;
    world.events.length = 0;
  }
  return { world, ...seen };
};

const rounds = Array.from({ length: 40 }, (_, i) => play(i + 1));

describe('a round played back from its seed and log', () => {
  const ended = (by: Ending) => rounds.filter(({ world }) => world.ended === by);

  it('reaches the same score and the same end at the same step', () => {
    for (const [i, { world }] of rounds.entries())
      expect(replay(i + 1, world.log), `seed ${i + 1}`).toEqual({
        score: world.score,
        ended: world.ended,
        steps: world.steps,
      });
  });

  it('is tried on rounds with a jump tapped between two steps, a drop, a glide and a stomp chain', () => {
    expect(rounds.filter((round) => round.tapped).length, 'a jump pressed and let go between steps').toBeGreaterThan(0);
    expect(rounds.filter((round) => round.dropped).length, 'a drop through a ledge').toBeGreaterThan(0);
    expect(rounds.filter((round) => round.glided).length, 'a glide').toBeGreaterThan(0);
    expect(rounds.filter((round) => round.chained).length, 'two stomps before landing').toBeGreaterThan(0);
  });

  it('is tried on rounds ended by a beam and by a bug', () => {
    expect(ended('beam').length).toBeGreaterThan(0);
    expect(ended('crawler').length + ended('shooter').length).toBeGreaterThan(0);
  });

  it('stops after an hour of steps, whatever the log says, when the round never ends', () => {
    const noBugs = { ...TUNING, bugsAtStart: 0, bugCap: 0, dotMax: 0 };
    const rightThenLeftInAFortnight: Log = [
      [0, 0b10],
      [120 * 3600 * 24 * 14, 0b01],
    ];

    expect(replay(1, rightThenLeftInAFortnight, noBugs)).toEqual({ score: 0, ended: null, steps: 432_000 });
  });
});

describe('a log packed to send', () => {
  it('writes each change as the steps since the one before and a letter for its bits', () => {
    expect(
      packLog([
        [0, 2],
        [5, 6],
        [130, 0],
        [131, 31],
      ]),
    ).toBe('0C5G125A1f');
  });

  it('reads back as the log it packed, for every round played', () => {
    for (const { world } of rounds) expect(unpackLog(packLog(world.log))).toEqual(world.log);
  });

  it('reads back an empty log as one', () => {
    expect(unpackLog('')).toEqual([]);
  });

  it.each([
    ['bits beyond the five a step has', '0g'],
    ['a change without its bits', '0C5'],
    ['bits without a step', 'C'],
    ['a change in the same step as the one before', '3C0D'],
    ['a step written with a leading zero', '3C05D'],
    ['a negative step', '-3C'],
    ['anything else', '0C 5D'],
  ])('reads as nothing given %s', (_case, packed) => {
    expect(unpackLog(packed)).toBeUndefined();
  });
});

describe('the build tag', () => {
  it('is the digest of the tuning and of forty rounds played to their end', () => {
    const played = JSON.stringify([TUNING, ...rounds.map(({ world }) => world)]);
    const digest = createHash('sha256').update(played).digest('base64url').slice(0, 16);

    expect(
      digest,
      'Bug run plays a round differently, and a round sent from an older build would replay wrong: set BUILD_TAG to the digest received.',
    ).toBe(BUILD_TAG);
  });
});
