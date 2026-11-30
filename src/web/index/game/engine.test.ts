import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { runPlan } from '../runPlan';
import {
  collected,
  createPlay,
  enter,
  landmark,
  type Play,
  type PlayOptions,
  padCharge,
  poppedSlot,
  pressJump,
  resizePlay,
  skip,
  slotsFilled,
  stepPlay,
  visorStage,
} from './engine';
import { COLLECTIBLES } from './level';
import { bigClimb } from './levels/bigClimb';
import { bigClimbRoute } from './levels/bigClimbRoute';
import { type BootLevel, boot } from './levels/boot';
import { bootRoute } from './levels/bootRoute';
import { driven } from './playLevel';
import { collectedPitch, RUNNER_SOUNDS } from './runnerSound';

const BEAMED_IN = 1.3;

const SUMMIT_FLAG = COLLECTIBLES.findIndex(({ name }) => name === 'Summit flag');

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

const bigClimbStory = () => {
  const story = runPlan(FIXTURES.guardian.figures, {
    reader: FIXTURES.guardian.subject,
    gitlabYear: FIXTURE_YEAR,
  }).levels.find(({ id }) => id === 'big-climb');
  if (!story) throw new Error('The big climb is not in the run');
  return story;
};

const climb = (play: Play) =>
  driven(play, bigClimbRoute(), 60, (now) => !!now.level.geometry.collectible?.got && !now.runner.air);

const climbed = () => climb(createPlay(bigClimb(bigClimbStory())));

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

describe('the collectibles found so far', () => {
  it('stay found when the play enters the next level, counting the whole run', () => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }));
    driven(play, bootRoute(), 40, (now) => !!now.level.geometry.collectible?.got);
    enter(play, bigClimb(bigClimbStory()));
    climb(play);
    driven(play, () => ({}), 1);

    expect({ collected: collected(play), stage: visorStage(play) }).toEqual({ collected: 2, stage: 1 });
    expect(play.events).toContainEqual({ kind: 'toast', text: 'Summit flag · 2 of 9' });
  });

  it('count out of the collectibles the run’s levels hold, one HUD slot each', () => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }), { runKits: [1, 2, 13] });
    driven(play, bootRoute(), 40, (now) => !!now.level.geometry.collectible?.got);
    driven(play, () => ({}), 1);

    expect(play.events).toContainEqual({ kind: 'toast', text: 'Boot chip · 1 of 2' });
    expect(slotsFilled(play)).toEqual([true, false]);
  });
});

describe('a landmark the runner has passed', () => {
  const marked = () => {
    const play = standing();
    const { x, y } = play.runner;
    landmark(play, { id: 'here', text: 'Here', x, y, top: y - 40 });
    return play;
  };
  const toasted = (play: Play) => play.events.filter((event) => event.kind === 'toast' && event.mark === 'here').length;

  it('toasts once while the runner stands at it', () => {
    const play = marked();
    driven(play, () => ({}), 5);

    expect(toasted(play)).toBe(1);
  });

  it('toasts again each time the runner walks away and comes back', () => {
    const play = marked();
    for (let visit = 0; visit < 2; visit++) {
      driven(play, () => ({ right: true }), 1);
      driven(play, () => ({ left: true }), 1);
    }

    expect(toasted(play)).toBe(3);
  });

  it('toasts no more for a step or two to either side', () => {
    const play = marked();
    driven(play, () => ({ right: true }), 0.3);
    driven(play, () => ({ left: true }), 0.3);

    expect(toasted(play)).toBe(1);
  });

  it('toasts once when it was named from afar and the runner then walks up to it', () => {
    const play = standing();
    const { x, y } = play.runner;
    landmark(play, { id: 'here', text: 'Here', x: x + 120, y, top: y - 40 });
    driven(play, () => ({ right: true }), 1.5);

    expect(toasted(play)).toBe(1);
  });

  it('stays pinned with its text and place until the level is entered again', () => {
    const play = marked();
    driven(play, () => ({ right: true }), 1);

    expect(play.labels.map(({ id, text }) => ({ id, text }))).toEqual([{ id: 'here', text: 'Here' }]);
    enter(play, play.level);
    expect(play.labels).toEqual([]);
  });
});

describe('while the run wipes to the next level', () => {
  const wiping = () => {
    const play = standing();
    play.wiping = true;
    return play;
  };

  it('holds the runner where it stands, whatever is pressed', () => {
    const play = wiping();
    const { x, y } = play.runner;
    driven(play, () => ({ right: true, jump: true }), 0.5);
    expect({ x: play.runner.x, y: play.runner.y, moved: play.moved, jumped: play.jumped }).toEqual({
      x,
      y,
      moved: false,
      jumped: false,
    });
  });

  it('drops a jump pressed during the wipe rather than jumping once it ends', () => {
    const play = wiping();
    pressJump(play);
    stepPlay(play, 1 / 60);
    play.wiping = false;
    driven(play, () => ({}), 0.3);
    expect(play.jumped).toBe(false);
  });

  it('lets no glide engage, however long the jump is held', () => {
    const play = wiping();
    Object.assign(play.runner, { y: play.runner.y - 80, air: 1, jumps: 2, vy: 20 });
    let glided = false;
    driven(
      play,
      (now) => {
        glided ||= now.runner.glide;
        return { jump: true };
      },
      0.2,
    );
    expect(glided).toBe(false);
  });

  it('lets the runner move again once the wipe is over', () => {
    const play = wiping();
    const { x } = play.runner;
    play.wiping = false;
    driven(play, () => ({ right: true }), 0.3);
    expect(play.runner.x).toBeGreaterThan(x);
  });
});

describe('beaming out', () => {
  const ready = (options: PlayOptions = {}) => {
    const play = createPlay(boot({ id: 'boot', name: 'Boot' }), options);
    driven(play, () => ({}), BEAMED_IN);
    return play;
  };

  const onPad = (play: Play) => {
    const { pad } = play.level.geometry;
    Object.assign(play.runner, { x: pad.x + pad.w / 2, y: pad.y });
    driven(
      play,
      () => ({}),
      3.5,
      (now) => !!now.tp,
    );
    return play.tp;
  };

  const skipped = (play: Play) => {
    skip(play);
    return play.tp;
  };

  it('beams out neither from the pad nor from Skip while the run wipes', () => {
    const wiping = (play: Play) => Object.assign(play, { wiping: true });
    expect(onPad(wiping(ready()))).toBeNull();
    expect(skipped(wiping(ready()))).toBeNull();
  });

  it('beams out of a level in a second, from the pad or from Skip', () => {
    const beam = { dur: 1, rev: true, final: false };
    expect(onPad(ready())).toMatchObject(beam);
    expect(skipped(ready())).toMatchObject(beam);
  });

  it('beams out of the last level from the pad for 1.8 seconds in the wide white column', () => {
    expect(onPad(ready({ final: true }))).toMatchObject({ dur: 1.8, rev: true, final: true });
  });

  it('skips the last level in a second, still in the wide white column', () => {
    expect(skipped(ready({ final: true }))).toMatchObject({ dur: 1, rev: true, final: true });
  });

  it('keeps the last beam-out short under reduced motion, from the pad or from Skip', () => {
    const beam = { dur: 0.05, rev: true, final: true };
    expect(onPad(ready({ final: true, still: true }))).toMatchObject(beam);
    expect(skipped(ready({ final: true, still: true }))).toMatchObject(beam);
  });
});

describe('the pad, once the payoff is up', () => {
  const paidOff = (options: PlayOptions = {}) =>
    driven(createPlay(boot({ id: 'boot', name: 'Boot' }), options), bootRoute(), 40, (now) => now.level.done);

  const toPad = (play: Play) => {
    const { pad } = play.level.geometry;
    Object.assign(play.runner, { x: pad.x + pad.w / 2, y: pad.y, air: 0, vx: 0, vy: 0 });
    return play;
  };

  const beamsOutAfter = (play: Play) => {
    const from = play.T;
    driven(
      play,
      () => ({}),
      6,
      (now) => !!now.tp,
    );
    return play.tp ? play.T - from : Number.POSITIVE_INFINITY;
  };

  it.each([
    ['', {}],
    [' under reduced motion', { still: true }],
  ])('waits until the payoff has been up three seconds before beaming out%s', (_, options) => {
    expect(beamsOutAfter(toPad(paidOff(options)))).toBeCloseTo(3, 1);
  });

  it('charges while the runner waits on it', () => {
    const play = toPad(paidOff());
    driven(play, () => ({}), 1.5);
    expect(padCharge(play)).toBeCloseTo(0.5, 1);
  });

  it('beams out a runner who arrives later than that after the usual hold', () => {
    const play = paidOff();
    driven(play, () => ({}), 3);
    expect(beamsOutAfter(toPad(play))).toBeCloseTo(0.45, 1);
  });

  it('lets Skip beam out at once', () => {
    const play = toPad(paidOff());
    skip(play);
    expect(play.tp).toMatchObject({ t: 0, dur: 1, rev: true });
  });
});

describe('resizing the view mid-level', () => {
  it('keeps the collected Summit flag in its own slot and does not offer it again', () => {
    const play = climbed();
    resizePlay(play, { W: 640, H: 360 });

    expect(play.level.geometry.collectible).toMatchObject({ i: SUMMIT_FLAG, seed: 91, got: true });
    expect(play.got.map((got, index) => (got ? index : -1)).filter((index) => index >= 0)).toEqual([SUMMIT_FLAG]);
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

describe('the HUD slots', () => {
  it('fills the Summit flag’s HUD slot when the flag reaches the runner, not on contact, and pops it', () => {
    const story = runPlan(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).levels.find(({ id }) => id === 'big-climb');
    if (!story) throw new Error('The big climb is not in the run');
    const play = createPlay(bigClimb(story));
    driven(play, bigClimbRoute(), 60, (now) => !!now.level.geometry.collectible?.got);
    const touched = { carried: slotsFilled(play)[SUMMIT_FLAG], popped: poppedSlot(play) };
    driven(play, () => ({}), 0.45);
    const flying = { carried: slotsFilled(play)[SUMMIT_FLAG], popped: poppedSlot(play) };
    driven(play, () => ({}), 0.1);

    expect([touched, flying, { carried: slotsFilled(play)[SUMMIT_FLAG], popped: poppedSlot(play) }]).toEqual([
      { carried: false, popped: undefined },
      { carried: false, popped: undefined },
      { carried: true, popped: SUMMIT_FLAG },
    ]);
  });
});

describe('the sounds a play asks for', () => {
  const asked = (play: Play) => play.events.flatMap((event) => (event.kind === 'sound' ? [event.sound.label] : []));
  const boots = (options: PlayOptions = {}) => createPlay(boot({ id: 'boot', name: 'Boot' }), options);
  const settled = (options: PlayOptions = {}) => {
    const play = driven(boots(options), () => ({}), BEAMED_IN);
    play.events.splice(0);
    return play;
  };

  it('beams in as a level is entered', () => {
    expect(asked(boots())).toEqual(['Beam in']);
  });

  it('jumps, jumps again in the air, and lands, in that order', () => {
    const play = settled();
    driven(
      play,
      (now) => ({ jump: now.T < BEAMED_IN + 0.05 || (now.T > BEAMED_IN + 0.3 && now.T < BEAMED_IN + 0.35) }),
      2,
    );

    expect(asked(play)).toEqual(['Jump', 'Double jump', 'Land']);
  });

  it('steps once a stride while it runs, and not while it stands', () => {
    const play = settled();
    driven(play, () => ({}), 1);
    expect(asked(play)).toEqual([]);

    driven(play, () => ({ right: true }), 1.2);
    expect(asked(play)).toEqual(['Run', 'Run', 'Run']);
  });

  it('raises each collect by the number of collectibles held', () => {
    const play = boots();
    play.got[SUMMIT_FLAG] = true;
    driven(play, bootRoute(), 40, (now) => !!now.level.geometry.collectible?.got);

    expect(play.events).toContainEqual({ kind: 'sound', sound: RUNNER_SOUNDS.collect, pitch: collectedPitch(2) });
  });

  it('beams out of a level, and out of the last one from its pad with the long beam', () => {
    const { pad } = settled().level.geometry;
    const fromPad = (play: Play) => {
      Object.assign(play.runner, { x: pad.x + pad.w / 2, y: pad.y });
      return driven(
        play,
        () => ({}),
        3.5,
        (now) => !!now.tp,
      );
    };
    const skipped = (play: Play) => {
      skip(play);
      return play;
    };

    expect(asked(fromPad(settled())).at(-1)).toBe('Beam out');
    expect(asked(fromPad(settled({ final: true }))).at(-1)).toBe('Final beam out');
    expect(asked(skipped(settled({ final: true })))).toEqual(['Beam out']);
  });
});
