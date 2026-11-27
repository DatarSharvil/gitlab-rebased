import { describe, expect, it } from 'vitest';
import { STORY_CONTEXT, storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { archetype } from '../../archetype';
import { COMPLEX_CASES, EDGE_CASES, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { type ComplexLevel, complex } from './complex';
import { walkRoute } from './walkRoute';

const levelOf = (figures: StoryFigures) => complex(storyOf('complex', figures));

const laidOut = (figures: StoryFigures) => createPlay(levelOf(figures)).level as ComplexLevel;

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
    ['maximum', FIXTURES.maximum.figures, 12, 59],
  ] as const)(
    'links every tower of a %s year to home on a scripted run, then beams out',
    (_, figures, towers, counted) => {
      const level = levelOf(figures);
      const play = playLevel(level, walkRoute(), 40);

      expect({
        towers: level.towers.length,
        linked: level.towers.filter(({ on }) => on).length,
        counted: level.counted,
        done: play.level.done,
        collectible: play.level.geometry.collectible,
        beamedOut: play.beamedOut,
        toasts: toasts(play).at(-1),
      }).toEqual({
        towers,
        linked: towers,
        counted,
        done: true,
        collectible: null,
        beamedOut: true,
        toasts: 'Network lit',
      });
    },
  );

  it('names each tower for its project as it is linked, bundled as the beacons are', () => {
    const play = playLevel(levelOf(FIXTURES.maximum.figures), walkRoute(), 40);

    expect(play.labels.map(({ text }) => text).sort()).toEqual(
      storyOf('beacons', FIXTURES.maximum.figures)
        .objects?.beacons?.map(({ name, merged, projects }) => `${name} and ${projects - 1} more · ${merged} changes`)
        .sort(),
    );
  });

  it('lights the network at once for a reader with one project: no towers, nothing to count', () => {
    const level = levelOf(FIXTURES.minimum.figures);
    const play = playLevel(level, walkRoute(), 40);

    expect({
      towers: level.towers.length,
      counted: level.counted,
      done: play.level.done,
      beamedOut: play.beamedOut,
      toasts: toasts(play),
    }).toEqual({ towers: 0, counted: undefined, done: true, beamedOut: true, toasts: ['Network lit'] });
  });

  it('links towers as the runner walks the hall, counting the projects they stand for', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    const play = driven(
      createPlay(level),
      () => ({ right: true }),
      20,
      (now) => now.runner.x > (now.level as ComplexLevel).home.x,
    );
    const linked = level.towers.filter(({ on }) => on);

    expect(linked.length).toBeGreaterThan(3);
    expect(linked.length).toBeLessThan(14);
    expect(level.counted).toBe(linked.reduce((sum, { projects }) => sum + projects, 0));
    expect(play.level.done).toBe(false);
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

  it('links the projects of a year with nothing merged by its contributions', () => {
    const figures = EDGE_CASES.nothingMerged;
    const levels = storyLevels(figures, STORY_CONTEXT, archetype(figures, 'code'), 'code');
    expect(levels.find(({ id }) => id === 'complex')?.noun).toEqual(expect.objectContaining({ one: 'contribution' }));
  });
});
