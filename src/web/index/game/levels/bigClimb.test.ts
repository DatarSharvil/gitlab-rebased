import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { DUO_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { viewOf } from '../view';
import { bigClimb } from './bigClimb';
import { bigClimbRoute, liftRoute } from './bigClimbRoute';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures): StoryLevel | undefined =>
  storyLevels(figures, CONTEXT).find(({ id }) => id === 'big-climb');

const levelOf = (figures: StoryFigures) => {
  const story = storyOf(figures);
  if (!story) throw new Error('The big climb is not in the run');
  return bigClimb(story);
};

const SHOWN = [
  ...Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const),
  ['heavy Duo', DUO_CASES.heavy] as const,
];

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

describe('The big climb', () => {
  it('rides the service lift past every month to the summit, lifting March as the peak', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, liftRoute(), 40);

    expect({ done: level.done, counted: level.counted, beamedOut: play.beamedOut }).toEqual({
      done: true,
      counted: 12,
      beamedOut: true,
    });
    expect(toasts(play)).toEqual(
      expect.arrayContaining([
        'Service lift · rising',
        'Jan · 2 changes',
        'Jul · 1 change',
        'Mar · your peak',
        'Summit',
      ]),
    );
  });

  it.each(SHOWN)('climbs every stone of the %s year, takes the Summit flag and lifts the peak month', (_, figures) => {
    const level = levelOf(figures);
    const play = playLevel(level, bigClimbRoute(), 60);

    expect({
      collected: level.geometry.collectible?.got,
      lifted: level.peak.lift,
      done: level.done,
      counted: level.counted,
      beamedOut: play.beamedOut,
      lift: level.lift.state,
    }).toEqual({ collected: true, lifted: 1, done: true, counted: 12, beamedOut: true, lift: 'idle' });
    expect(toasts(play)).toContain('Summit flag · 1 of 8');
  });

  it('is left out of a year with nothing merged', () => {
    expect(storyOf(EDGE_CASES.nothingMerged)).toBeUndefined();
  });

  it.each([
    ['guardian', FIXTURES.guardian.figures, 18],
    ['maximum', FIXTURES.maximum.figures, 53],
  ] as const)('lifts the %s year’s peak stone %i pixels, a heavy year scaled to fit the gorge', (_, figures, rise) => {
    const { peak } = createPlay(levelOf(figures)).level as ReturnType<typeof bigClimb>;
    expect(peak.rest - peak.top).toBe(rise);
  });

  it('leaves the stones unread and the peak down while the runner stands on the floor', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    playLevel(level, () => ({}), 5);
    expect({ counted: level.counted, lifted: level.peak.lift, done: level.done }).toEqual({
      counted: 0,
      lifted: 0,
      done: false,
    });
  });

  it.each([
    ['desktop', 1280, 720, 1],
    ['wide desktop', 1920, 1080, 1],
    ['landscape phone', 852, 393, 3],
    ['small landscape phone', 667, 375, 2],
    ['tablet', 1180, 820, 2],
  ] as const)('shows the service lift at arrival on a %s', (_, width, height, dpr) => {
    const { W, H } = viewOf(width, height, dpr);
    const level = levelOf(FIXTURES.guardian.figures);
    const play = atMoment(level, 'arrival', bigClimbRoute(), { view: { W, H } });
    const { lift } = level;

    expect(lift.x).toBeLessThan(play.cam + W);
    expect(lift.x + lift.w).toBeGreaterThan(play.cam);
    expect(lift.cur).toBeGreaterThan(play.camY);
    expect(lift.cur).toBeLessThan(play.camY + H);
  });

  it('draws every moment of the climb, the gorge built once', () => {
    const play = createPlay(levelOf(FIXTURES.guardian.figures));
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = bigClimbRoute();
    let builds = 0;
    const build = play.level.build;
    play.level.build = (...args) => {
      builds++;
      return build(...args);
    };
    driven(
      play,
      (now) => {
        drawPlay(surface, now);
        return route(now);
      },
      60,
    );

    expect(play.beamedOut).toBe(true);
    expect(builds).toBe(1);
  });

  it('lays the gorge out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => {
      const { tips, ...geometry } = createPlay(levelOf(FIXTURES.guardian.figures), { view: { W, H: 300 } }).level
        .geometry;
      return { ...geometry, tips: tips?.map(({ done, ...tip }) => tip) };
    };
    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(760);
  });
});
