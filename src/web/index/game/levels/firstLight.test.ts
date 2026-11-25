import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { type FirstLightLevel, firstLight } from './firstLight';
import { firstLightRoute } from './firstLightRoute';

const story = (from: number) => ({ id: 'first-light', name: 'First light', hours: { from, to: from + 6 } }) as const;

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const mapValues = (fixtures: typeof FIXTURES): Record<string, StoryFigures> =>
  Object.fromEntries(Object.entries(fixtures).map(([name, { figures }]) => [name, figures]));

const litHours = (level: FirstLightLevel) =>
  level.notches.filter((notch) => notch.used && notch.lit > 0).map((notch) => notch.i);

const pastFirstBreak = () => {
  const play = createPlay(firstLight(story(12))) as Play & { level: FirstLightLevel };
  driven(play, () => ({}), 1.3);
  const gap = play.level.breaks[0];
  play.runner.x = (gap?.x ?? 0) + (gap?.w ?? 0) + 10;
  return play;
};

describe('First light', () => {
  it('reads the clock across the terrace, lights the afternoon, then beams out from the pad', () => {
    const level = firstLight(story(12));
    const play = playLevel(level, firstLightRoute(), 40);

    expect({ done: level.done, beamedOut: play.beamedOut, collectible: level.geometry.collectible }).toEqual({
      done: true,
      beamedOut: true,
      collectible: null,
    });
    expect(litHours(level)).toEqual([12, 13, 14, 15, 16, 17, 18]);
    expect(toasts(play)).toEqual(['Afternoon read']);
  });

  it('reaches the pad and lands the moment for every fixture that shows First light', () => {
    const fixtures = { ...mapValues(FIXTURES), nothingMerged: EDGE_CASES.nothingMerged };
    const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };
    const played = Object.entries(fixtures).flatMap(([name, figures]) => {
      const shown = storyLevels(figures, context).find((each) => each.id === 'first-light');
      if (!shown) return [];
      const level = firstLight(shown);
      const play = playLevel(level, firstLightRoute(), 40);
      return [[name, { done: level.done, beamedOut: play.beamedOut, lit: litHours(level).length }]];
    });

    expect(played.length).toBe(Object.keys(fixtures).length);
    for (const [, outcome] of played) expect(outcome).toEqual({ done: true, beamedOut: true, lit: 4 });
  });

  it('lights the reader’s own hours, not the kit’s fixed 06 to 12', () => {
    const lit = (from: number) => {
      const level = firstLight(story(from));
      playLevel(level, firstLightRoute(), 40);
      return { lit: litHours(level), done: level.done };
    };

    expect(lit(0)).toEqual({ lit: [0, 1, 2, 3, 4, 5, 6], done: true });
    expect(lit(6)).toEqual({ lit: [6, 7, 8, 9, 10, 11, 12], done: true });
    expect(lit(18)).toEqual({ lit: [18, 19, 20, 21, 22, 23, 24], done: true });
  });

  it('lands the moment once the sweep passes the last of the reader’s hours', () => {
    const level = firstLight(story(6));
    const play = atMoment(level, 'payoff', firstLightRoute());

    expect(level.done).toBe(true);
    expect(level.dial.sweep).toBeGreaterThanOrEqual(12.5);
    expect(level.dial.sweep).toBeLessThan(16);
    expect(play.beamedOut).toBe(false);
  });

  it('counts the hours read so far for the counter line', () => {
    const level = firstLight(story(12));
    createPlay(level);
    expect(level.counted).toBe(0);

    playLevel(level, firstLightRoute(), 40);
    expect(level.counted).toBe(24);
  });

  it('puts a runner who falls through a break in the terrace back on the stone before it', () => {
    const level = firstLight(story(12));
    level.layout(300);
    const gap = level.breaks[0];
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        return fell ? {} : { right: true };
      },
      10,
    );

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y, air: play.runner.air }).toEqual({
      x: (gap?.x ?? 0) - 10,
      y: level.geometry.PY,
      air: 0,
    });
  });

  it('stops a runner who does not jump at the pillar’s left side', () => {
    const play = pastFirstBreak();
    driven(play, () => ({ right: true }), 4);

    expect(play.runner.x).toBe(play.level.pillar.x - 6);
  });

  it('gets the runner over the pillar with one jump from the ground', () => {
    const play = pastFirstBreak();
    const { pillar } = play.level;
    const route = firstLightRoute();
    let jumps = 0;
    driven(
      play,
      (now) => {
        const keys = route(now);
        if (keys.jump) jumps++;
        return keys;
      },
      4,
      (now) => now.runner.x > pillar.x + pillar.w + 6,
    );

    expect({ past: play.runner.x > pillar.x + pillar.w + 6, jumps }).toEqual({ past: true, jumps: 1 });
  });

  it('draws every moment of a run across the terrace', () => {
    const { play } = drawnRun(firstLight(story(12)), firstLightRoute(), 40);

    expect(play.beamedOut).toBe(true);
  });

  it('lays the terrace out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => createPlay(firstLight(story(12)), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(936);
  });
});
