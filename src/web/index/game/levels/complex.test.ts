import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { COMPLEX_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { type ComplexLevel, complex } from './complex';
import { complexRoute } from './complexRoute';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures): StoryLevel | undefined =>
  storyLevels(figures, CONTEXT).find(({ id }) => id === 'complex');

const levelOf = (figures: StoryFigures) => {
  const story = storyOf(figures);
  if (!story) throw new Error('no Complex');
  return complex(story);
};

const laidOut = (figures: StoryFigures) => createPlay(levelOf(figures)).level as ComplexLevel;

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const SHOWN = {
  minimum: FIXTURES.minimum.figures,
  sparse: FIXTURES.sparse.figures,
  guardian: FIXTURES.guardian.figures,
  mentor: FIXTURES.mentor.figures,
  engine: FIXTURES.engine.figures,
  pioneer: FIXTURES.pioneer.figures,
  refactorer: FIXTURES.refactorer.figures,
  artisan: FIXTURES.artisan.figures,
  maximum: FIXTURES.maximum.figures,
  linked: COMPLEX_CASES.linked,
};

describe('The complex', () => {
  it.each([
    ['sparse', FIXTURES.sparse.figures, 3, 3],
    ['guardian', FIXTURES.guardian.figures, 8, 8],
    ['maximum', FIXTURES.maximum.figures, 14, 59],
  ] as const)(
    'links every tower of a %s year to home on a scripted run, then beams out',
    (_, figures, towers, counted) => {
      const level = levelOf(figures);
      const play = playLevel(level, complexRoute(), 40);

      expect({
        towers: level.towers.length,
        linked: level.towers.filter(({ on }) => on).length,
        counted: level.counted,
        done: level.done,
        collectible: level.geometry.collectible,
        beamedOut: play.beamedOut,
        toasts: toasts(play),
      }).toEqual({
        towers,
        linked: towers,
        counted,
        done: true,
        collectible: null,
        beamedOut: true,
        toasts: ['Network lit'],
      });
    },
  );

  it('lights the network at once for a reader with one project: no towers, nothing to count', () => {
    const level = levelOf(FIXTURES.minimum.figures);
    const play = playLevel(level, complexRoute(), 40);

    expect({
      towers: level.towers.length,
      counted: level.counted,
      done: level.done,
      beamedOut: play.beamedOut,
      toasts: toasts(play),
    }).toEqual({ towers: 0, counted: undefined, done: true, beamedOut: true, toasts: ['Network lit'] });
  });

  it.each(Object.entries(SHOWN))(
    'opens the %s payoff with the network lit and the runner in the hall',
    (_, figures) => {
      const play = atMoment(levelOf(figures), 'payoff', complexRoute(), { still: true });

      expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
    },
  );

  it('links towers as the runner walks the hall, counting the projects they stand for', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    driven(
      createPlay(level),
      () => ({ right: true }),
      20,
      (now) => now.runner.x > (now.level as ComplexLevel).home.x,
    );
    const linked = level.towers.filter(({ on }) => on);

    expect(linked.length).toBeGreaterThan(3);
    expect(linked.length).toBeLessThan(14);
    expect(level.counted).toBe(linked.reduce((sum, { projects }) => sum + projects, 0));
    expect(level.done).toBe(false);
  });

  it('keeps the kit’s towers, alternating either side of home, for a year that fits', () => {
    const level = laidOut(FIXTURES.guardian.figures);
    const home = level.home.x + 18;

    expect(level.towers.map(({ x }) => Math.sign(x - home))).toEqual([-1, 1, -1, 1, -1, 1, -1, 1]);
    expect(level.towers.map(({ w, h }) => [w, h])).toEqual([
      [16, 40],
      [22, 68],
      [28, 96],
      [16, 54],
      [22, 82],
      [28, 40],
      [16, 68],
      [22, 96],
    ]);
  });

  it.each(Object.entries(SHOWN))('stands every %s tower in the hall, between spawn and the terminal', (_, figures) => {
    const level = laidOut(figures);
    const { spawn } = level.geometry;

    for (const t of level.towers) {
      expect(t.x).toBeGreaterThanOrEqual(spawn.x - 20);
      expect(t.x + t.w).toBeLessThanOrEqual(level.term.x - 20);
    }
  });

  it('lights the reader’s people in the windows, shared among the towers', () => {
    expect(laidOut(FIXTURES.guardian.figures).towers.map(({ people }) => people)).toEqual(Array(8).fill(3));
  });

  it('lights one window a tower for a reader who worked with no one', () => {
    const alone = { ...FIXTURES.guardian.figures, uniqueCollaborators: 0 };

    expect(laidOut(alone).towers.map(({ people }) => people)).toEqual(Array(8).fill(1));
  });

  it('is left out of the run for a year with nothing merged', () => {
    expect(storyOf(EDGE_CASES.nothingMerged)).toBeUndefined();
  });

  it('lays the hall out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) =>
      createPlay(levelOf(FIXTURES.guardian.figures), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(1104);
  });

  it('draws every moment of a wide run, from the dark hall to the beam out', () => {
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = complexRoute();
    const play = driven(
      createPlay(levelOf(FIXTURES.maximum.figures)),
      (now) => {
        drawPlay(surface, now);
        return route(now);
      },
      40,
    );

    expect(play.beamedOut).toBe(true);
  });
});
