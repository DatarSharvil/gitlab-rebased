import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { driven, playLevel } from '../playLevel';
import { firstCommit } from './firstCommit';
import { firstCommitRoute } from './firstCommitRoute';

const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures) => storyLevels(figures, context).find(({ id }) => id === 'first-commit');

const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const SHOWN = Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const);

describe('First commit', () => {
  it.each(SHOWN)('traces the signal, lights the stone and beams out for the %s year', (_, figures) => {
    const story = storyOf(figures);
    if (!story) throw new Error('First commit is not in the run');
    const level = firstCommit(story);
    const play = playLevel(level, firstCommitRoute(), 30);

    expect({
      collected: level.geometry.collectible?.got,
      traced: level.traced,
      lit: level.lit,
      done: level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ collected: true, traced: true, lit: 1, done: true, beamedOut: true });
    expect(toasts(play)).toEqual(['Issue stub · 1 of 8', 'First signal traced']);
  });

  it('cuts the first merge’s date into the stone', () => {
    const story = storyOf(FIXTURES.minimum.figures);
    if (!story) throw new Error('First commit is not in the run');
    expect(firstCommit(story).date).toBe('10/02');
  });

  it('lights the stone ahead of the runner, past the signal beam', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    if (!story) throw new Error('First commit is not in the run');
    const level = firstCommit(story);
    const play = createPlay(level);
    driven(play, firstCommitRoute(), 30, (now) => now.level.done);

    expect(level.traced).toBe(true);
    expect(level.stations.stone.x).toBeGreaterThan(play.runner.x + 20);
    expect(level.stations.stone.x - play.runner.x).toBeLessThan(play.view.W * 0.5);
  });

  it('leaves the stone dark until the runner reaches the cairn', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    if (!story) throw new Error('First commit is not in the run');
    const level = firstCommit(story);
    const play = playLevel(level, () => ({}), 5);

    expect({ traced: level.traced, lit: level.lit, done: level.done, beamedOut: play.beamedOut }).toEqual({
      traced: false,
      lit: 0,
      done: false,
      beamedOut: false,
    });
  });

  it('draws every moment of the run, the shore built once', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    if (!story) throw new Error('First commit is not in the run');
    const play = createPlay(firstCommit(story));
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = firstCommitRoute();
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
      30,
    );

    expect(play.beamedOut).toBe(true);
    expect(builds).toBe(1);
  });

  it('is left out of a year with nothing merged', () => {
    expect(storyOf(EDGE_CASES.nothingMerged)).toBeUndefined();
  });

  it('lays the shore out from the 480 pixel reference width, whatever the width of the screen', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    if (!story) throw new Error('First commit is not in the run');
    const placed = (W: number) => createPlay(firstCommit(story), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(888);
  });
});
