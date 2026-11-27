import { describe, expect, it } from 'vitest';
import { STORY_CONTEXT, storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { archetype } from '../../archetype';
import { EDGE_CASES, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { firstCommit } from './firstCommit';
import { firstCommitRoute } from './firstCommitRoute';

const levelOf = (figures: StoryFigures) => firstCommit(storyOf('first-commit', figures));

const SHOWN = Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures] as const);

describe('First commit', () => {
  it.each(SHOWN)('traces the signal, lights the stone and beams out for the %s year', (_, figures) => {
    const level = levelOf(figures);
    const play = playLevel(level, firstCommitRoute(), 30);

    expect({
      collected: play.level.geometry.collectible?.got,
      traced: level.traced,
      lit: level.lit,
      done: play.level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ collected: true, traced: true, lit: 1, done: true, beamedOut: true });
    expect(toasts(play)).toEqual(['Issue stub · 1 of 8', 'First signal traced']);
  });

  it('cuts the first merge’s date into the stone', () => {
    expect(levelOf(FIXTURES.minimum.figures).date).toBe('10/02');
  });

  it('lights the stone ahead of the runner, past the signal beam', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = createPlay(level);
    driven(play, firstCommitRoute(), 30, (now) => now.level.done);

    expect(level.traced).toBe(true);
    expect(level.stations.stone.x).toBeGreaterThan(play.runner.x + 20);
    expect(level.stations.stone.x - play.runner.x).toBeLessThan(play.view.W * 0.5);
  });

  it('leaves the stone dark until the runner reaches the cairn', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, () => ({}), 5);

    expect({ traced: level.traced, lit: level.lit, done: play.level.done, beamedOut: play.beamedOut }).toEqual({
      traced: false,
      lit: 0,
      done: false,
      beamedOut: false,
    });
  });

  it('traces the first contribution of a year with nothing merged', () => {
    const figures = EDGE_CASES.nothingMerged;
    const levels = storyLevels(figures, STORY_CONTEXT, archetype(figures, 'code'), 'code');
    expect(levels.find(({ id }) => id === 'first-commit')?.name).toBe('First contribution');
  });
});
