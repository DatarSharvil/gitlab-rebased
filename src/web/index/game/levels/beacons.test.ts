import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { BEACON_CASES, COLLABORATION_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { type BeaconsLevel, beacons } from './beacons';
import { walkRoute } from './walkRoute';

const levelOf = (figures: StoryFigures) => beacons(storyOf('beacons', figures));

const laidOut = (figures: StoryFigures) => createPlay(levelOf(figures)).level as BeaconsLevel;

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
      const play = playLevel(level, walkRoute(), 30);

      expect({
        pillars: level.beacons.length,
        lit: level.beacons.filter(({ on }) => on).length,
        counted: level.counted,
        done: play.level.done,
        collectible: play.level.geometry.collectible,
        beamedOut: play.beamedOut,
      }).toEqual({ pillars, lit: pillars, counted, done: true, collectible: null, beamedOut: true });
    },
  );

  it('names each project and its changes as its beacon lights, private ones by their place in the row', () => {
    const play = playLevel(levelOf(FIXTURES.sparse.figures), walkRoute(), 30);

    expect(toasts(play)).toEqual(['project 1 · 5 changes', 'gitlab · 4 changes', 'project 3 · 4 changes']);
  });

  it('keeps each lit beacon’s name pinned above its flame', () => {
    const level = levelOf(FIXTURES.sparse.figures);
    const play = playLevel(level, walkRoute(), 30);

    expect(play.labels.map(({ text, x }) => ({ text, x }))).toEqual(
      level.beacons.map(({ label, x }) => ({ text: label, x })),
    );
    expect(play.labels.every(({ top }, i) => top < play.level.geometry.PY - (level.beacons[i]?.h ?? 0))).toBe(true);
  });

  it('names each beacon again as the runner walks back past it', () => {
    const level = levelOf(FIXTURES.sparse.figures);
    const play = createPlay(level);
    const xs = () => level.beacons.map(({ x }) => x);
    driven(
      play,
      () => ({ right: true }),
      20,
      (now) => now.runner.x > Math.max(...xs()) + 80,
    );
    driven(
      play,
      () => ({ left: true }),
      20,
      (now) => now.runner.x < Math.min(...xs()) - 80,
    );

    expect(toasts(play)).toEqual([
      'project 1 · 5 changes',
      'gitlab · 4 changes',
      'project 3 · 4 changes',
      'project 3 · 4 changes',
      'gitlab · 4 changes',
      'project 1 · 5 changes',
    ]);
  });

  it('names a bundled beacon for its busiest project and the others it stands for', () => {
    const said = toasts(playLevel(levelOf(FIXTURES.maximum.figures), walkRoute(), 30));

    expect(said[0]).toBe('gitlab and 4 more · 483 changes');
    expect(said.at(-1)).toBe('secret-detection and 3 more · 4 changes');
  });

  it('lights beacons as the runner walks the road, counting the projects they stand for', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    const play = driven(
      createPlay(level),
      () => ({ right: true }),
      20,
      (now) => now.runner.x > now.level.geometry.LW * 0.47,
    );
    const lit = level.beacons.filter(({ on }) => on).length;

    expect(lit).toBeGreaterThan(3);
    expect(lit).toBeLessThan(12);
    expect(level.counted).toBe(lit * 5);
    expect(play.level.done).toBe(false);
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
    expect(() => storyOf('beacons', FIXTURES.minimum.figures)).toThrow('out of the run');
    expect(() => storyOf('beacons', EDGE_CASES.nothingMerged)).toThrow('out of the run');
  });

  it('labels each beacon of a collaboration year with the contributions made there', () => {
    const { designer } = COLLABORATION_CASES;
    const story = storyOf(
      'beacons',
      designer.figures,
      { reader: designer.subject, gitlabYear: FIXTURE_YEAR },
      'collaboration',
    );
    const play = playLevel(beacons(story), walkRoute(), 60);

    expect(toasts(play)).toEqual(
      expect.arrayContaining(['harbor-docs · 192 contributions', 'signal-garden · 8 contributions']),
    );
  });
});
