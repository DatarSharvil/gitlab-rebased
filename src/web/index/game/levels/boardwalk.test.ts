import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { driven, playLevel } from '../playLevel';
import { type BoardwalkStory, boardwalk } from './boardwalk';
import { boardwalkRoute } from './boardwalkRoute';

const storyOf = (total: number, per: number, monthLines: number[]): BoardwalkStory => ({
  id: 'boardwalk',
  name: 'Boardwalk',
  objects: { planks: { per, count: Math.ceil(total / per), monthLines } },
  copy: { arrival: { headline: [], body: [] }, counter: { total, unit: 'planks laid' } },
});

const SHAPES = {
  'a single merge': storyOf(1, 1, []),
  'a sparse year': storyOf(21, 1, [1, 3, 4, 6, 11, 14, 15, 17, 18, 20]),
  'a guardian’s year': storyOf(34, 1, [2, 5, 13, 17, 20, 22, 23, 26, 30, 32, 33]),
  'the maximum year': storyOf(1362, 25, [5, 9, 17, 22, 26, 30, 34, 38, 43, 48, 52]),
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

describe('Boardwalk', () => {
  it.each(Object.entries(SHAPES))(
    'lays every plank, takes the Merge plank and beams out from the pad, for %s',
    (_, story) => {
      const level = boardwalk(story);
      const play = playLevel(level, boardwalkRoute(), 40);

      expect({
        laid: level.planks.filter((plank) => plank.t >= 1).length,
        counted: level.counted,
        collected: level.geometry.collectible?.got,
        done: level.done,
        beamedOut: play.beamedOut,
      }).toEqual({
        laid: story.objects?.planks?.count,
        counted: story.copy.counter?.total,
        collected: true,
        done: true,
        beamedOut: true,
      });
      expect(toasts(play).sort()).toEqual(['Boardwalk laid', 'Merge plank · 1 of 8']);
    },
  );

  it('raises each plank out of the water just ahead of the runner, and counts the changes as they rise', () => {
    const level = boardwalk(SHAPES['the maximum year']);
    const play = createPlay(level);
    driven(play, boardwalkRoute(), 40, (now) => (now.level as typeof level).planks.filter((p) => p.on).length >= 10);

    expect(level.planks.filter((plank) => plank.on)).toHaveLength(10);
    expect(level.planks.every((plank) => plank.on === plank.x - 46 < play.runner.x)).toBe(true);
    expect(level.counted).toBe(250);
  });

  it('hangs a lamp at each month line and leaves a gap there to jump', () => {
    const story = SHAPES['a guardian’s year'];
    const level = boardwalk(story);
    level.layout(300);
    const { planks } = level;
    const step = (i: number) => (planks[i + 1]?.x ?? 0) - (planks[i]?.x ?? 0);

    expect(level.lamps.map((lamp) => lamp.i + 1)).toEqual(story.objects?.planks?.monthLines);
    expect(level.lamps.map((lamp) => step(lamp.i) - step(0))).toEqual(level.lamps.map(() => 34));
  });

  it('puts a runner who walks into a gap back on the last plank that has risen', () => {
    const level = boardwalk(SHAPES['a guardian’s year']);
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        return fell ? {} : { right: true };
      },
      12,
    );
    const second = level.planks[1];

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y, air: play.runner.air }).toEqual({
      x: (second?.x ?? 0) + (second?.w ?? 0) - 10,
      y: level.geometry.PY,
      air: 0,
    });
  });

  it('starts over on Restart, every plank back under the water but the one beside the spawn', () => {
    const level = boardwalk(SHAPES['a guardian’s year']);
    const play = createPlay(level);
    driven(play, boardwalkRoute(), 6);
    expect(level.counted).toBeGreaterThan(1);
    driven(play, () => ({ restart: true }), 0.05);

    expect({ on: level.planks.filter((plank) => plank.on).length, counted: level.counted, done: level.done }).toEqual({
      on: 1,
      counted: 1,
      done: false,
    });
  });

  it('lays the boardwalk out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => {
      const { level } = createPlay(boardwalk(SHAPES['a guardian’s year']), { view: { W, H: 300 } });
      return level.geometry;
    };

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(1104);
  });

  it('draws every moment of a run across the water, the boardwalk built once and each plank baked in as it lands', () => {
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const level = boardwalk(SHAPES['a guardian’s year']);
    const play = createPlay(level);
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = boardwalkRoute();
    let builds = 0;
    const build = level.build;
    level.build = (...args) => {
      builds++;
      return build(...args);
    };
    driven(
      play,
      (now) => {
        drawPlay(surface, now);
        return route(now);
      },
      40,
    );

    expect({ beamedOut: play.beamedOut, builds, baked: level.planks.every((plank) => plank.baked) }).toEqual({
      beamedOut: true,
      builds: 1,
      baked: true,
    });
  });
});
