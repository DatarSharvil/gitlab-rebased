import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { storyLevels } from '../storyLevels';
import { createPlay, type Play, resizePlay } from './engine';
import { bigClimb } from './levels/bigClimb';
import { bigClimbRoute } from './levels/bigClimbRoute';
import { type BootLevel, boot } from './levels/boot';
import { driven } from './playLevel';

const BEAMED_IN = 1.3;

const standing = (): Play & { level: BootLevel } => {
  const play = createPlay(boot({ id: 'boot', name: 'Boot' })) as Play & { level: BootLevel };
  driven(play, () => ({}), BEAMED_IN);
  return play;
};

const highest = (play: Play, keys: Parameters<typeof driven>[1], seconds: number) => {
  let top = play.runner.y;
  driven(
    play,
    (now) => {
      top = Math.min(top, now.runner.y);
      return keys(now);
    },
    seconds,
  );
  return top;
};

describe('the runner', () => {
  it('runs at 92 pixels a second', () => {
    const play = standing();
    driven(play, () => ({ right: true }), 0.6);
    expect(play.runner.vx).toBeCloseTo(92, 0);
  });

  it('jumps about 45.7 pixels', () => {
    const play = standing();
    const floor = play.runner.y;
    const top = highest(play, (now) => ({ jump: now.T < BEAMED_IN + 0.05 }), 1);
    expect(floor - top).toBeGreaterThan(44);
    expect(floor - top).toBeLessThan(46);
  });

  it('adds about 37.7 pixels with a second jump at the top of the first', () => {
    const play = standing();
    const floor = play.runner.y;
    let presses = 0;
    let last = false;
    const top = highest(
      play,
      (now) => {
        const atApex = now.runner.air > 0 && now.runner.vy >= 0;
        const jump = presses === 0 || (presses === 1 && atApex);
        if (jump && !last) presses++;
        last = jump;
        return { jump };
      },
      1.5,
    );
    expect(floor - top).toBeGreaterThan(44 + 36);
    expect(floor - top).toBeLessThan(46 + 38);
  });

  it('glides, holding a second jump, falling about 34 pixels a second rather than accelerating', () => {
    const play = standing();
    let fastest = 0;
    let step = 0;
    driven(
      play,
      (now) => {
        step++;
        if (now.runner.glide) fastest = Math.max(fastest, now.runner.vy);
        return { jump: step < 3 || step > 20 };
      },
      1.5,
    );
    expect(fastest).toBeGreaterThan(30);
    expect(fastest).toBeLessThanOrEqual(34 + 120 / 60);
  });

  it('is stopped from the side by a solid platform', () => {
    const play = standing();
    driven(play, () => ({ right: true }), 3);
    expect(play.runner.x).toBe(play.level.stations.outcrop.x - 6);
  });

  it('lands on a one-way platform from below', () => {
    const play = standing();
    const { ledge } = play.level.stations;
    play.runner.x = ledge.x + 13;
    driven(play, (now) => ({ jump: now.T < BEAMED_IN + 0.05 }), 1.2);
    expect(play.runner.y).toBe(play.level.geometry.PY - ledge.h);
  });

  it('can still jump for a tenth of a second after running off an edge', () => {
    const early = standing();
    const { shelf } = early.level.stations;
    Object.assign(early.runner, { x: shelf.x + shelf.w - 2, y: early.level.geometry.PY - shelf.h });
    driven(early, (now) => ({ right: true, jump: now.runner.coy > 0 }), 0.3);
    expect(early.jumped).toBe(true);

    const late = standing();
    Object.assign(late.runner, { x: shelf.x + shelf.w - 2, y: late.level.geometry.PY - shelf.h });
    let offFor = 0;
    driven(
      late,
      (now) => {
        if (now.runner.air) offFor += 1 / 60;
        return { right: true, jump: offFor > 0.15 };
      },
      0.4,
    );
    expect(late.jumped).toBe(false);
    expect(late.djumped).toBe(true);
  });
});

describe('resizing the view mid-level', () => {
  const climbed = () => {
    const story = storyLevels(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).find(({ id }) => id === 'big-climb');
    if (!story) throw new Error('The big climb is not in the run');
    const play = createPlay(bigClimb(story));
    driven(play, bigClimbRoute(), 60, (now) => !!now.level.geometry.collectible?.got && !now.runner.air);
    return play;
  };

  it('keeps the collected Summit flag in its own slot and does not offer it again', () => {
    const play = climbed();
    resizePlay(play, { W: 640, H: 360 });

    expect(play.level.geometry.collectible).toMatchObject({ i: 5, seed: 91, got: true });
    expect(play.got.map((got, index) => (got ? index : -1)).filter((index) => index >= 0)).toEqual([5]);
    play.events.splice(0);
    driven(play, () => ({}), 2);
    expect(play.events.filter((event) => event.kind === 'announce')).toEqual([]);
  });

  it('keeps the runner standing where it was rather than dropping it to the ground', () => {
    const play = climbed();
    const { PY } = play.level.geometry;
    const above = PY - play.runner.y;
    expect(above).toBeGreaterThan(100);

    resizePlay(play, { W: 640, H: 360 });
    const next = play.level.geometry;
    driven(play, () => ({}), 1);

    expect(play.runner.air).toBe(0);
    expect(next.PY - play.runner.y).toBeGreaterThan(100);
  });
});
