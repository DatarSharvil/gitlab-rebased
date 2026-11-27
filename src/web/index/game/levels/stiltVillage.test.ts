import { describe, expect, it } from 'vitest';
import { STORY_CONTEXT, storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { DUO_CASES, EDGE_CASES, FIXTURE_INSTANCE, FIXTURES } from '../../figureFixtures';
import { runPlan } from '../../runPlan';
import type { StoryFigures } from '../../storyFigures';
import { collected, createPlay, type Play } from '../engine';
import { listed, type ReadLine } from '../levelText';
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
      done: play.level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ houses: [13, 11, 8, 6, 5, 4, 3, 2, 1], lit: 53, counted: 244, done: true, beamedOut: true });
    expect(toasts(play)).toEqual([
      '@mkhalil · 64 exchanges',
      '@jbrennan · 51 exchanges',
      '@lena.hoffmann · 38 exchanges',
      '@samuel.adeyemi · 27 exchanges',
      '@hana.sato · 22 exchanges',
      '@rpatel · 17 exchanges',
      '@ezhang · 12 exchanges',
      '@fdubois · 8 exchanges',
      '@olarsen · 5 exchanges',
      'Village lit',
      'Heart · 1 of 8',
    ]);
  });

  const forty = {
    ...FIXTURES.guardian.figures,
    uniqueCollaborators: 40,
    topCollaborators: Array.from({ length: 40 }, (_, index) => ({
      username: `teammate${index}`,
      exchanges: 40 - index,
    })),
  };
  const linkedPlay = (figures: StoryFigures) =>
    playLevel(
      stiltVillage(storyOf('stilt-village', figures, { ...STORY_CONTEXT, instanceUrl: FIXTURE_INSTANCE })),
      stiltVillageRoute(),
      60,
    );
  const readList = (play: Play) =>
    play.labels.reduce<ReadLine[]>((read, mark) => {
      const line = listed(read, mark);
      if (line) read.push(line);
      return read;
    }, []);

  it('names one teammate on each house of a village of forty, and links every house to their profile', () => {
    const play = linkedPlay(forty);

    expect(toasts(play).filter((text) => text.startsWith('@'))).toHaveLength(24);
    expect(toasts(play).some((text) => text.includes('more'))).toBe(false);
    expect(play.labels.slice(0, 2).map(({ text }) => text)).toEqual([
      '@teammate0 · 40 exchanges',
      '@teammate1 · 39 exchanges',
    ]);
    expect(play.labels.map(({ href }) => href)).toEqual(
      Array.from({ length: 24 }, (_, index) => `https://gitlab.example/teammate${index}`),
    );
  });

  it('keeps the read list to the five teammates with the most exchanges, the one the copy names highlighted', () => {
    expect(readList(linkedPlay(forty))).toEqual([
      { id: 'house-0', text: '@teammate0 · 40 exchanges', href: 'https://gitlab.example/teammate0', key: true },
      { id: 'house-1', text: '@teammate1 · 39 exchanges', href: 'https://gitlab.example/teammate1' },
      { id: 'house-2', text: '@teammate2 · 38 exchanges', href: 'https://gitlab.example/teammate2' },
      { id: 'house-3', text: '@teammate3 · 37 exchanges', href: 'https://gitlab.example/teammate3' },
      { id: 'house-4', text: '@teammate4 · 36 exchanges', href: 'https://gitlab.example/teammate4' },
    ]);
  });

  it('lights a village of forty teammates, their twenty-four closest housed, to the count its caption names', () => {
    const level = levelOf(forty);
    const play = playLevel(level, stiltVillageRoute(), 60);

    expect({
      houses: level.houses.length,
      counted: level.counted,
      done: play.level.done,
      beamedOut: play.beamedOut,
    }).toEqual({ houses: 24, counted: 684, done: true, beamedOut: true });
  });

  it('sets its caption on the band, so it reads over the lit houses', () => {
    expect(levelOf(FIXTURES.guardian.figures).captionBand).toBe(true);
  });

  it('counts every exchange of each fixture whose Stilt village counts any', () => {
    const fixtures: Record<string, StoryFigures> = {
      ...Object.fromEntries(Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures])),
      nothingMerged: EDGE_CASES.nothingMerged,
      ...DUO_CASES,
    };
    const played = Object.entries(fixtures).flatMap(([name, figures]) => {
      const story = runPlan(figures, STORY_CONTEXT).levels.find(({ id }) => id === 'stilt-village');
      if (!story?.copy.counter) return [];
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
    expect(play.level.done).toBe(false);
  });

  it('sets every house on a deck, a water gap after every third, rooflines varied', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const decks = level.layout(300).plats.filter((p) => p.g);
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
    const first = level.layout(300).plats.filter((p) => p.g)[1];
    const play = playLevel(
      level,
      (now) => (now.level.fall || toasts(now).includes('Into the water') ? {} : { right: true }),
      12,
    );

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y }).toEqual({
      x: (first?.x ?? 0) + (first?.w ?? 0) - 10,
      y: play.level.geometry.PY,
    });
  });
});
