import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { BEACON_CASES, COLLABORATION_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { RUNNER_SOUNDS } from '../runnerSound';
import { type BeaconsLevel, beacons } from './beacons';
import { beaconsRoute } from './beaconsRoute';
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
  it('stops a runner who only walks at the stones, so the Waylight takes the climb', () => {
    const play = playLevel(levelOf(FIXTURES.maximum.figures), walkRoute(), 30);

    expect({ got: play.level.geometry.collectible?.got, beamedOut: play.beamedOut }).toEqual({
      got: false,
      beamedOut: false,
    });
  });

  it('lights each stump’s vine from the roots up once the runner lands on it, and not before', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    const play = createPlay(level);
    let litUnlanded = false;
    const watch = () => {
      litUnlanded ||= level.stumps.some(({ on, lit }) => !on && lit > 0);
    };
    driven(play, beaconsRoute(), 20, () => {
      watch();
      return level.perch.on;
    });
    driven(play, () => ({}), 0.4);
    const climbing = level.perch.lit;
    driven(play, beaconsRoute(), 30, (now) => {
      watch();
      return now.beamedOut;
    });

    expect({ litUnlanded, climbing: climbing > 0 && climbing < 1, lit: level.stumps.map(({ lit }) => lit) }).toEqual({
      litUnlanded: false,
      climbing: true,
      lit: [1, 1, 1, 1],
    });
  });

  it('leaves every stump dark for a runner who never lands on one', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    playLevel(level, walkRoute(), 30);

    expect(level.stumps.map(({ lit }) => lit)).toEqual([0, 0, 0, 0]);
  });

  it('climbs each stump a single jump at a time: between the first two beacons, the pair midway, and near the end', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    const play = playLevel(level, beaconsRoute(), 40);
    const jumps = play.events.filter((event) => event.kind === 'sound' && event.sound === RUNNER_SOUNDS.jump);
    const xs = level.beacons.map(({ x }) => x);
    const between = (x: number, a: number, b: number) => (xs[a] ?? 0) < x && x < (xs[b] ?? 0);
    const [first, low, perch, end] = level.stumps.map(({ x }) => x);
    const n = xs.length;

    expect({
      got: play.level.geometry.collectible?.got,
      jumps: jumps.length,
      doubled: play.djumped,
      beamedOut: play.beamedOut,
      first: between(first ?? 0, 0, 1),
      pair: between(low ?? 0, n / 2 - 1, n / 2) && between(perch ?? 0, n / 2 - 1, n / 2),
      end: between(end ?? 0, n - 3, n - 2),
    }).toEqual({ got: true, jumps: 4, doubled: false, beamedOut: true, first: true, pair: true, end: true });
  });

  it.each([
    ['single', BEACON_CASES.single, 1, 1],
    ['sparse', FIXTURES.sparse.figures, 3, 3],
    ['guardian', FIXTURES.guardian.figures, 8, 8],
    ['engine', FIXTURES.engine.figures, 10, 20],
    ['maximum', FIXTURES.maximum.figures, 12, 59],
  ] as const)(
    'lights every beacon of a %s year in turn on a scripted run, jumps for the Waylight, then beams out',
    (_, figures, pillars, counted) => {
      const level = levelOf(figures);
      const play = playLevel(level, beaconsRoute(), 30);

      expect({
        pillars: level.beacons.length,
        lit: level.beacons.filter(({ on }) => on).length,
        counted: level.counted,
        done: play.level.done,
        collected: play.level.geometry.collectible?.got,
        beamedOut: play.beamedOut,
      }).toEqual({ pillars, lit: pillars, counted, done: true, collected: true, beamedOut: true });
    },
  );

  it('names each project and its changes as its beacon lights, private ones by their place in the row', () => {
    const play = playLevel(levelOf(FIXTURES.sparse.figures), beaconsRoute(), 30);

    expect(toasts(play)).toEqual([
      'project 1 · 5 changes',
      'gitlab · 4 changes',
      'Waylight · 1 of 9',
      'project 3 · 4 changes',
    ]);
  });

  it('keeps each lit beacon’s name pinned above its flame', () => {
    const level = levelOf(FIXTURES.sparse.figures);
    const play = playLevel(level, beaconsRoute(), 30);

    expect(play.labels.map(({ text, x }) => ({ text, x }))).toEqual(
      level.beacons.map(({ label, x }) => ({ text: label, x })),
    );
    expect(play.labels.every(({ top }, i) => top < play.level.geometry.PY - (level.beacons[i]?.h ?? 0))).toBe(true);
  });

  it('names a beacon again as the runner walks back past it', () => {
    const level = levelOf(FIXTURES.sparse.figures);
    const play = createPlay(level);
    const last = () => Math.max(...level.beacons.map(({ x }) => x));
    driven(play, beaconsRoute(), 20, (now) => now.runner.x > last() + 80);
    driven(
      play,
      () => ({ left: true }),
      20,
      (now) => now.runner.x < last() - 10,
    );

    expect(toasts(play)).toEqual([
      'project 1 · 5 changes',
      'gitlab · 4 changes',
      'Waylight · 1 of 9',
      'project 3 · 4 changes',
      'project 3 · 4 changes',
    ]);
  });

  it('names a bundled beacon for its busiest project and the others it stands for', () => {
    const said = toasts(playLevel(levelOf(FIXTURES.maximum.figures), beaconsRoute(), 30));

    expect(said[0]).toBe('gitlab and 4 more · 483 changes');
    expect(said.at(-1)).toBe('secret-detection and 3 more · 4 changes');
  });

  it('lights beacons as the runner walks the road, counting the projects they stand for', () => {
    const level = levelOf(FIXTURES.maximum.figures);
    const play = driven(createPlay(level), beaconsRoute(), 20, (now) => now.runner.x > now.level.geometry.LW * 0.47);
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

  it('raises no beacon for a reader with one project, merged or worked on', () => {
    expect(storyOf('beacons', FIXTURES.minimum.figures).objects?.beacons).toEqual([]);
    expect(storyOf('beacons', EDGE_CASES.nothingMerged).objects?.beacons).toEqual([]);
  });

  it('labels each beacon of a year with no merge with the contributions made there', () => {
    const { designer } = COLLABORATION_CASES;
    const story = storyOf('beacons', designer.figures, { reader: designer.subject, gitlabYear: FIXTURE_YEAR });
    const play = playLevel(beacons(story), beaconsRoute(), 60);

    expect(toasts(play)).toEqual(
      expect.arrayContaining(['harbor-docs · 192 contributions', 'signal-garden · 8 contributions']),
    );
  });
});
