import { describe, expect, it } from 'vitest';
import { advance, type Bug, bugTarget, createWorld, GROUND, stepWorld, TUNING, W, type World } from './world';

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
