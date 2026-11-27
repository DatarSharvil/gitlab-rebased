import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { COLLABORATION_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { mergeSpan } from '../../levelCopy';
import { spoken } from '../../phrases';
import { createPlay, resizePlay } from '../engine';
import { captionOf, listed, type ReadLine } from '../levelText';
import { driven, playLevel } from '../playLevel';
import { canal } from './canal';
import { canalRoute } from './canalRoute';

const route = canalRoute();

const LABELS = ['6 changes merged', '7 changes merged', '7 changes merged', '7 changes merged', '7 changes merged'];

const SHOWN = Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const);

describe('The canal', () => {
  it.each(SHOWN)(
    'opens every branch that carries changes on a %s year, takes the Canal drop and beams out from the pad',
    (_, figures) => {
      const story = storyOf('canal', figures);
      const level = canal(story);
      const play = playLevel(level, route(), 60);

      expect({
        counted: level.counted,
        open: level.branches.every((branch) => branch.open === branch.changes > 0),
        rise: level.rise,
        collected: play.level.geometry.collectible?.got,
        done: play.level.done,
        beamedOut: play.beamedOut,
      }).toEqual({
        counted: figures.totalMergedMRs,
        open: true,
        rise: 1,
        collected: true,
        done: true,
        beamedOut: true,
      });
      expect(toasts(play)).toEqual(expect.arrayContaining(['Merged to main', 'Canal drop · 1 of 8']));
    },
  );

  it('opens a branch as the runner reaches it, the water rising and the caption counting its changes', () => {
    const story = storyOf('canal', FIXTURES.guardian.figures);
    const level = canal(story);
    const play = createPlay(level);
    const low = level.surface(level.c0 + 20);
    driven(play, route(), 60, () => level.branches.filter((branch) => branch.pour >= 1).length >= 2);

    expect(level.branches.map((branch) => branch.open)).toEqual([true, true, false, false, false]);
    expect(level.surface(level.c0 + 20)).toBeLessThan(low);
    expect({ counted: level.counted, done: play.level.done }).toEqual({ counted: 13, done: false });
    expect(spoken(captionOf(story, play.level.done, level.counted).counter)).toBe('13 of 34 changes merged');
    expect(toasts(play)).toEqual(['6 changes merged', '7 changes merged']);
  });

  it('keeps the branches already opened open and poured through a resize, without toasting them again', () => {
    const level = canal(storyOf('canal', FIXTURES.guardian.figures));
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
    expect(play.labels.map(({ text }) => text)).toEqual(['6 changes merged', '7 changes merged']);
  });

  it('keeps each pipe’s label at its pipe, out of the list under the title', () => {
    const level = canal(storyOf('canal', FIXTURES.guardian.figures));
    const play = playLevel(level, route(), 60);
    const read = play.events.reduce<ReadLine[]>((lines, event) => {
      const mark = event.kind === 'toast' && play.labels.find(({ id }) => id === event.mark);
      const line = mark && listed(lines, mark);
      return line ? [...lines, line] : lines;
    }, []);

    expect(level.branches.every((branch) => branch.open)).toBe(true);
    expect(read).toEqual([]);
    expect(play.labels.map(({ text, x }) => ({ text, x }))).toEqual(
      level.branches.map(({ x }, i) => ({ text: LABELS[i], x })),
    );
  });

  it('stays merged to main through a resize once the lever is thrown', () => {
    const story = storyOf('canal', FIXTURES.guardian.figures);
    const level = canal(story);
    const play = createPlay(level);
    driven(play, route(), 60, () => play.level.done);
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
    const level = canal(storyOf('canal', FIXTURES.guardian.figures));
    const play = createPlay(level);
    driven(play, route(), 60, () => play.level.done);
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
      const branches = storyOf('canal', figures).place?.canal?.branches ?? [];

      expect(branches.reduce((sum, count) => sum + count, 0)).toBe(figures.totalMergedMRs);
    }
  });

  it('names the median time from open to merged on arrival, and again once merged', () => {
    const story = storyOf('canal', { ...FIXTURES.guardian.figures, medianMergeHours: 19.4 });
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
    const story = storyOf('canal', { ...FIXTURES.guardian.figures, medianMergeHours: null });

    expect(spoken(captionOf(story, false, 0).headline)).toBe('Your changes flow to main');
    expect(spoken(captionOf(story, true, 34).body)).toBe('All 34 changes are on main.');
    expect(spoken(captionOf(story, true, 34).counter)).toBe('34 changes');
  });

  it('speaks of one change as one', () => {
    const story = storyOf('canal', { ...FIXTURES.guardian.figures, totalMergedMRs: 1, medianMergeHours: 26 });

    expect(spoken(captionOf(story, false, 0).headline)).toBe('Your change merged in 26 hours');
    expect(spoken(captionOf(story, false, 0).body)).toBe(
      'From opening the merge request to merging it. One pipe pours it into the canal.',
    );
    expect(spoken(captionOf(story, true, 1).body)).toBe(
      'Your change is on main. It got there 26 hours after you opened it.',
    );
  });

  it('names a merge time under an hour in minutes, in every line that carries it', () => {
    const story = storyOf('canal', { ...FIXTURES.guardian.figures, medianMergeHours: 0.4 });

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
    const level = canal(storyOf('canal', FIXTURES.guardian.figures));
    const play = playLevel(level, route(), 60);

    expect({ done: play.level.done, doubled: play.djumped, glided: play.glided }).toEqual({
      done: true,
      doubled: true,
      glided: true,
    });
  });

  it('stops a runner who only single jumps at the first wide break, and one who never glides at the widest', () => {
    const reached = (moves: Parameters<typeof canalRoute>[0]) => {
      const level = canal(storyOf('canal', FIXTURES.guardian.figures));
      playLevel(level, canalRoute(moves)(), 40);
      return level.branches.map((branch) => branch.open);
    };

    expect(reached({ doubles: false })).toEqual([true, true, false, false, false]);
    expect(reached({ glides: false })).toEqual([true, true, true, true, false]);
  });

  it('puts a runner who walks into a break back on the walk before it', () => {
    const level = canal(storyOf('canal', FIXTURES.guardian.figures));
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
    expect({ y: play.runner.y, air: play.runner.air }).toEqual({ y: play.level.geometry.PY, air: 0 });
  });

  it('pours a collaboration year’s contributions through the pipes, every pipe open at the end', () => {
    const { designer } = COLLABORATION_CASES;
    const story = storyOf(
      'canal',
      designer.figures,
      { reader: designer.subject, gitlabYear: FIXTURE_YEAR },
      'collaboration',
    );
    const level = canal(story);
    const play = playLevel(level, route(), 60);

    expect({ counted: level.counted, done: play.level.done, beamedOut: play.beamedOut }).toEqual({
      counted: 654,
      done: true,
      beamedOut: true,
    });
    expect(toasts(play)).toEqual(expect.arrayContaining(['131 contributions poured in', 'Every pipe open']));
    expect(toasts(play).join(' ')).not.toMatch(/merge/i);
  });
});
