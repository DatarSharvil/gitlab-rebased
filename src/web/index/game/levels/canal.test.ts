import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { mergeSpan } from '../../levelCopy';
import { spoken } from '../../phrases';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay, type Play, resizePlay } from '../engine';
import { captionOf } from '../levelText';
import { atMoment, driven, playLevel } from '../playLevel';
import { canal } from './canal';
import { canalRoute } from './canalRoute';

const route = canalRoute();

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures) => {
  const story = storyLevels(figures, CONTEXT).find(({ id }) => id === 'canal');
  if (!story) throw new Error('The canal is not in the run');
  return story;
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const SHOWN = Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const);

describe('The canal', () => {
  it.each(SHOWN)(
    'opens every branch that carries changes on a %s year, takes the Main drop and beams out from the pad',
    (_, figures) => {
      const story = storyOf(figures);
      const level = canal(story);
      const play = playLevel(level, route(), 60);

      expect({
        counted: level.counted,
        open: level.branches.every((branch) => branch.open === branch.changes > 0),
        rise: level.rise,
        collected: level.geometry.collectible?.got,
        done: level.done,
        beamedOut: play.beamedOut,
      }).toEqual({
        counted: figures.totalMergedMRs,
        open: true,
        rise: 1,
        collected: true,
        done: true,
        beamedOut: true,
      });
      expect(toasts(play)).toEqual(expect.arrayContaining(['Merged to main', 'Main drop · 1 of 8']));
    },
  );

  it.each(SHOWN)('opens the %s payoff merged to main, the runner on the walk', (_, figures) => {
    const play = atMoment(canal(storyOf(figures)), 'payoff', route(), { still: true });

    expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
  });

  it('opens a branch as the runner reaches it, the water rising and the caption counting its changes', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    const level = canal(story);
    const play = createPlay(level);
    const low = level.surface(level.c0 + 20);
    driven(play, route(), 60, () => level.branches.filter((branch) => branch.pour >= 1).length >= 2);

    expect(level.branches.map((branch) => branch.open)).toEqual([true, true, false, false, false]);
    expect(level.surface(level.c0 + 20)).toBeLessThan(low);
    expect({ counted: level.counted, done: level.done }).toEqual({ counted: 13, done: false });
    expect(spoken(captionOf(story, level.done, level.counted).counter)).toBe('13 of 34 changes merged');
    expect(toasts(play)).toEqual(['6 changes merged', '7 changes merged']);
  });

  it('keeps the branches already opened open and poured through a resize, without toasting them again', () => {
    const level = canal(storyOf(FIXTURES.guardian.figures));
    const play = createPlay(level);
    driven(play, route(), 60, () => level.branches.filter((branch) => branch.pour >= 1).length >= 2);
    const rise = level.rise;
    resizePlay(play, { W: 640, H: 360 });
    driven(play, () => ({}), 0.1);

    expect(level.branches.map(({ open, pour }) => ({ open, pour }))).toEqual([
      { open: true, pour: 1 },
      { open: true, pour: 1 },
      { open: false, pour: 0 },
      { open: false, pour: 0 },
      { open: false, pour: 0 },
    ]);
    expect({ rise: level.rise >= rise, counted: level.counted }).toEqual({ rise: true, counted: 13 });
    expect(toasts(play)).toEqual(['6 changes merged', '7 changes merged']);
  });

  it('stays merged to main through a resize once the lever is thrown', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    const level = canal(story);
    const play = createPlay(level);
    driven(play, route(), 60, () => level.done);
    const toasted = toasts(play).length;
    resizePlay(play, { W: 640, H: 360 });
    driven(play, () => ({}), 0.1);

    expect({ counted: level.counted, rise: level.rise, flood: level.flood, open: level.open }).toEqual({
      counted: FIXTURES.guardian.figures.totalMergedMRs,
      rise: 1,
      flood: 1,
      open: 1,
    });
    expect(toasts(play)).toHaveLength(toasted);
  });

  it('starts every branch shut again on Restart', () => {
    const level = canal(storyOf(FIXTURES.guardian.figures));
    const play = createPlay(level);
    driven(play, route(), 60, () => level.done);
    driven(play, () => ({ restart: true }), 0.05);

    expect({ open: level.branches.some((branch) => branch.open), rise: level.rise, counted: level.counted }).toEqual({
      open: false,
      rise: 0,
      counted: 0,
    });
  });

  it('shares every change out across the branches', () => {
    expect.assertions(SHOWN.length);
    for (const [, figures] of SHOWN) {
      const branches = storyOf(figures).place?.canal?.branches ?? [];

      expect(branches.reduce((sum, count) => sum + count, 0)).toBe(figures.totalMergedMRs);
    }
  });

  it('names the median time from open to merged on arrival, and again once merged', () => {
    const story = storyOf({ ...FIXTURES.guardian.figures, medianMergeHours: 19.4 });
    const play = playLevel(canal(story), route(), 60);
    const arrival = captionOf(story, false, 0);
    const payoff = captionOf(story, play.level.done, play.level.counted);

    expect(spoken(arrival.headline)).toBe('You merge a change in about 19 hours');
    expect(spoken(arrival.body)).toMatch(/Each pipe holds some of your 34 changes/);
    expect(spoken(payoff.headline)).toBe('Everything flows to main');
    expect(spoken(payoff.body)).toBe('All 34 changes are on main. Half of them took under 19 hours.');
    expect(spoken(payoff.counter)).toBe('34 changes · 19 hours to main');
  });

  it('leaves the merge time out where the year has none', () => {
    const story = storyOf({ ...FIXTURES.guardian.figures, medianMergeHours: null });

    expect(spoken(captionOf(story, false, 0).headline)).toBe('Your changes flow to main');
    expect(spoken(captionOf(story, true, 34).body)).toBe('All 34 changes are on main.');
    expect(spoken(captionOf(story, true, 34).counter)).toBe('34 changes');
  });

  it('speaks of one change as one', () => {
    const story = storyOf({ ...FIXTURES.guardian.figures, totalMergedMRs: 1, medianMergeHours: 26 });

    expect(spoken(captionOf(story, false, 0).headline)).toBe('Your change merged in 26 hours');
    expect(spoken(captionOf(story, false, 0).body)).toBe(
      'From opening the merge request to merging it. One pipe pours it into the canal.',
    );
    expect(spoken(captionOf(story, true, 1).body)).toBe(
      'Your change is on main. It got there 26 hours after you opened it.',
    );
  });

  it('names a merge time under an hour in minutes, in every line that carries it', () => {
    const story = storyOf({ ...FIXTURES.guardian.figures, medianMergeHours: 0.4 });

    expect(spoken(captionOf(story, false, 0).headline)).toBe('You merge a change in about 24 minutes');
    expect(spoken(captionOf(story, true, 34).body)).toBe(
      'All 34 changes are on main. Half of them took under 24 minutes.',
    );
    expect(spoken(captionOf(story, true, 34).counter)).toBe('34 changes · 24 minutes to main');
  });

  it.each([
    [0.001, '1 minute'],
    [0.4, '24 minutes'],
    [0.999, '1 hour'],
    [1, '1 hour'],
    [47.4, '47 hours'],
    [72, '3 days'],
  ])('says %d hours as %s', (hours, said) => {
    expect(mergeSpan(hours)).toBe(said);
  });

  it('takes a double jump and a glide to cross', () => {
    const level = canal(storyOf(FIXTURES.guardian.figures));
    const play = playLevel(level, route(), 60);

    expect({ done: level.done, doubled: play.djumped, glided: play.glided }).toEqual({
      done: true,
      doubled: true,
      glided: true,
    });
  });

  it('stops a runner who only single jumps at the first wide break, and one who never glides at the widest', () => {
    const reached = (moves: Parameters<typeof canalRoute>[0]) => {
      const level = canal(storyOf(FIXTURES.guardian.figures));
      playLevel(level, canalRoute(moves)(), 40);
      return level.branches.map((branch) => branch.open);
    };

    expect(reached({ doubles: false })).toEqual([true, true, false, false, false]);
    expect(reached({ glides: false })).toEqual([true, true, true, true, false]);
  });

  it('puts a runner who walks into a break back on the walk before it', () => {
    const level = canal(storyOf(FIXTURES.guardian.figures));
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        return fell ? {} : { right: true };
      },
      12,
    );

    expect(toasts(play)).toContain('Into the water');
    expect({ y: play.runner.y, air: play.runner.air }).toEqual({ y: level.geometry.PY, air: 0 });
  });

  it('lays the canal out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => createPlay(canal(storyOf(FIXTURES.guardian.figures)), { view: { W, H: 300 } }).level;

    expect(placed(900).geometry).toEqual(placed(480).geometry);
    expect(placed(480).geometry.LW).toBe(1488);
  });

  it('draws every moment of the walk to main, built once', () => {
    const { play, builds } = drawnRun(canal(storyOf(FIXTURES.guardian.figures)), route(), 60);

    expect({ beamedOut: play.beamedOut, builds }).toEqual({ beamedOut: true, builds: 1 });
  });
});
