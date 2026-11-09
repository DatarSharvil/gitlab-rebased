import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { BEACON_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { type BeaconsLevel, beacons } from './beacons';
import { beaconsRoute } from './beaconsRoute';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures): StoryLevel | undefined =>
  storyLevels(figures, CONTEXT).find(({ id }) => id === 'beacons');

const levelOf = (figures: StoryFigures) => {
  const story = storyOf(figures);
  if (!story) throw new Error('no Beacons');
  return beacons(story);
};

const laidOut = (figures: StoryFigures) => createPlay(levelOf(figures)).level as BeaconsLevel;

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const SHOWN = {
  single: BEACON_CASES.single,
  sparse: FIXTURES.sparse.figures,
  guardian: FIXTURES.guardian.figures,
  mentor: FIXTURES.mentor.figures,
  engine: FIXTURES.engine.figures,
  pioneer: FIXTURES.pioneer.figures,
  refactorer: FIXTURES.refactorer.figures,
  artisan: FIXTURES.artisan.figures,
  maximum: FIXTURES.maximum.figures,
};

describe('Beacons', () => {
  it.each([
    ['single', BEACON_CASES.single, 1, 1],
    ['sparse', FIXTURES.sparse.figures, 3, 3],
    ['guardian', FIXTURES.guardian.figures, 8, 8],
    ['engine', FIXTURES.engine.figures, 10, 20],
    ['maximum', FIXTURES.maximum.figures, 12, 59],
  ] as const)(
    'lights every beacon of a %s year in turn on a scripted run, then beams out',
    (_, figures, pillars, counted) => {
      const level = levelOf(figures);
      const play = playLevel(level, beaconsRoute(), 30);

      expect({
        pillars: level.beacons.length,
        lit: level.beacons.filter(({ on }) => on).length,
        counted: level.counted,
        done: level.done,
        collectible: level.geometry.collectible,
        beamedOut: play.beamedOut,
      }).toEqual({ pillars, lit: pillars, counted, done: true, collectible: null, beamedOut: true });
    },
  );

  it.each(Object.entries(SHOWN))(
    'opens the %s payoff with every beacon lit and the runner on the road',
    (_, figures) => {
      const play = atMoment(levelOf(figures), 'payoff', beaconsRoute(), { still: true });

      expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
    },
  );

  it('names each project and its changes as its beacon lights, private ones by their place in the row', () => {
    const play = playLevel(levelOf(FIXTURES.sparse.figures), beaconsRoute(), 30);

    expect(toasts(play)).toEqual(['project 1 · 5 changes', 'gitlab · 4 changes', 'project 3 · 4 changes']);
  });

  it('names a bundled beacon for its busiest project and the others it stands for', () => {
    const said = toasts(playLevel(levelOf(FIXTURES.maximum.figures), beaconsRoute(), 30));

    expect(said[0]).toBe('gitlab and 4 more · 483 changes');
    expect(said.at(-1)).toBe('secret-detection and 3 more · 4 changes');
  });

  it('lights beacons as the runner walks the road, counting the projects they stand for', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    driven(
      createPlay(level),
      () => ({ right: true }),
      20,
      (now) => now.runner.x > now.level.geometry.LW * 0.47,
    );
    const lit = level.beacons.filter(({ on }) => on).length;

    expect(lit).toBeGreaterThan(3);
    expect(lit).toBeLessThan(12);
    expect(level.counted).toBe(lit * 5);
    expect(level.done).toBe(false);
  });

  it.each(Object.entries(SHOWN))('raises the %s beacons in the order of the work, all under the sky', (_, figures) => {
    const level = laidOut(figures);
    const heights = level.beacons.map(({ h }) => h);

    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(Math.min(...heights.map((h) => level.geometry.PY - h))).toBeGreaterThanOrEqual(90);
  });

  it('keeps the kit’s heights while the busiest project fits, nine pixels a change', () => {
    expect(laidOut(FIXTURES.guardian.figures).beacons.map(({ h }) => h)).toEqual([71, 53, 44, 44, 35, 35, 35, 35]);
  });

  it('builds a single other project one beacon, standing on the road between spawn and pad', () => {
    const level = laidOut(BEACON_CASES.single);
    const [only] = level.beacons;

    expect(level.beacons).toHaveLength(1);
    expect(only?.x).toBeGreaterThan(level.geometry.spawn.x);
    expect(only?.x).toBeLessThan(level.geometry.pad.x);
  });

  it('is left out of the run for a reader with one project, or none merged', () => {
    expect(storyOf(FIXTURES.minimum.figures)).toBeUndefined();
    expect(storyOf(EDGE_CASES.nothingMerged)).toBeUndefined();
  });

  it('lays the road out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) =>
      createPlay(levelOf(FIXTURES.guardian.figures), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(912);
  });

  it('draws every moment of a wide run, from the dark road to the beam out', () => {
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = beaconsRoute();
    const play = driven(
      createPlay(levelOf(FIXTURES.maximum.figures)),
      (now) => {
        drawPlay(surface, now);
        return route(now);
      },
      30,
    );

    expect(play.beamedOut).toBe(true);
  });
});
