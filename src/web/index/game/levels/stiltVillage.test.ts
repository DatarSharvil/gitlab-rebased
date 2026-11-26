import { describe, expect, it } from 'vitest';
import { STORY_CONTEXT, storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { DUO_CASES, EDGE_CASES, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { collected, createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { stiltVillage } from './stiltVillage';
import { stiltVillageRoute } from './stiltVillageRoute';

const levelOf = (figures: StoryFigures) => stiltVillage(storyOf('stilt-village', figures));

describe('Stilt village', () => {
  it('lights every window house by house on a scripted run, then beams out from the pad', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, stiltVillageRoute(), 40);

    expect({
      houses: level.houses.map(({ v }) => v),
      lit: level.lit,
      counted: level.counted,
      done: level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ houses: [13, 11, 8, 6, 5, 4, 3, 2, 1], lit: 53, counted: 244, done: true, beamedOut: true });
    expect(toasts(play)).toEqual(['@mkhalil · 64 exchanges', 'Village lit', 'Heart · 1 of 8']);
  });

  it('lights a bundled village of more than twenty-four teammates to its whole count', () => {
    const topCollaborators = Array.from({ length: 30 }, (_, index) => ({
      username: `p${index}`,
      exchanges: 30 - index,
    }));
    const level = levelOf({ ...FIXTURES.guardian.figures, uniqueCollaborators: 30, topCollaborators });
    const play = playLevel(level, stiltVillageRoute(), 60);

    expect({
      houses: level.houses.length,
      counted: level.counted,
      done: level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ houses: 15, counted: 465, done: true, beamedOut: true });
  });

  it('counts every exchange of each fixture that shows Stilt village', () => {
    const fixtures: Record<string, StoryFigures> = {
      ...Object.fromEntries(Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures])),
      nothingMerged: EDGE_CASES.nothingMerged,
      ...DUO_CASES,
    };
    const played = Object.entries(fixtures).flatMap(([name, figures]) => {
      const story = storyLevels(figures, STORY_CONTEXT).find(({ id }) => id === 'stilt-village');
      if (!story) return [];
      const level = stiltVillage(story);
      playLevel(level, stiltVillageRoute(), 40);
      return [[name, level.counted === story.copy.counter?.total] as const];
    });

    expect(played.map(([name]) => name)).not.toContain('sparse');
    expect(played.length).toBeGreaterThan(8);
    for (const [, counted] of played) expect(counted).toBe(true);
  });

  it('counts the exchanges the lit windows stand for, five to a window, as the village lights', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = createPlay(level);
    driven(play, stiltVillageRoute(), 40, (now) => now.level.geometry.LW * 0.5 < now.runner.x);

    expect(level.lit).toBeGreaterThan(20);
    expect(level.lit).toBeLessThan(53);
    expect(level.counted).toBe(level.lit * 5);
    expect(level.done).toBe(false);
  });

  it('sets every house on a deck, a water gap after every third, rooflines varied', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    level.layout(300);
    const decks = level.geometry.plats.filter((p) => p.g);
    const onADeck = level.houses.every(({ x, w }) => decks.some((d) => x - 3 >= d.x && x + w + 3 <= d.x + d.w));

    expect({ decks: decks.length, onADeck }).toEqual({ decks: 4, onADeck: true });
    expect(new Set(level.houses.map(({ h, v, cols }) => h - Math.ceil(v / cols) * 7)).size).toBeGreaterThan(3);
  });

  it('puts the Heart on a roof the runner can climb to and take', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, stiltVillageRoute(), 40);

    expect(collected(play)).toBe(1);
    expect(play.beamedOut).toBe(true);
  });

  it('puts a runner who falls into a water gap back on the deck before it', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    level.layout(300);
    const first = level.geometry.plats.filter((p) => p.g)[1];
    const play = playLevel(level, (now) => (now.level.fall || toasts(now).length > 1 ? {} : { right: true }), 12);

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y }).toEqual({
      x: (first?.x ?? 0) + (first?.w ?? 0) - 10,
      y: level.geometry.PY,
    });
  });
});
