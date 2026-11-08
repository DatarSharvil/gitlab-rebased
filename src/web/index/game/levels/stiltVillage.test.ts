import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { DUO_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../frames/figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { collected, createPlay, type Play } from '../engine';
import { atMoment, driven, playLevel } from '../playLevel';
import { stiltVillage } from './stiltVillage';
import { stiltVillageRoute } from './stiltVillageRoute';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures): StoryLevel | undefined =>
  storyLevels(figures, CONTEXT).find(({ id }) => id === 'stilt-village');

const levelOf = (figures: StoryFigures) => {
  const story = storyOf(figures);
  if (!story) throw new Error('no Stilt village');
  return stiltVillage(story);
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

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
    expect(toasts(play)).toEqual(['@mkhalil · 64 exchanges', 'Village lit']);
  });

  it('reaches the pad and lands the moment for every fixture that shows Stilt village', () => {
    const fixtures: Record<string, StoryFigures> = {
      ...Object.fromEntries(Object.entries(FIXTURES).map(([name, { figures }]) => [name, figures])),
      nothingMerged: EDGE_CASES.nothingMerged,
      ...DUO_CASES,
    };
    const played = Object.entries(fixtures).flatMap(([name, figures]) => {
      const story = storyOf(figures);
      if (!story) return [];
      const level = stiltVillage(story);
      const play = playLevel(level, stiltVillageRoute(), 40);
      const payoff = atMoment(stiltVillage(story), 'payoff', stiltVillageRoute(), { still: true });
      return [
        [
          name,
          {
            done: level.done,
            beamedOut: play.beamedOut,
            counted: level.counted === story.copy.counter?.total,
            payoff: payoff.level.done && !payoff.runner.hidden,
          },
        ],
      ];
    });

    expect(played.map(([name]) => name)).not.toContain('sparse');
    expect(played.length).toBeGreaterThan(8);
    for (const [, outcome] of played)
      expect(outcome).toEqual({ done: true, beamedOut: true, counted: true, payoff: true });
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
    const route = stiltVillageRoute();
    const play = playLevel(
      level,
      (now) => {
        const art = now.level.geometry.art;
        if (!art || art.got || now.runner.x < art.x - 40) return route(now);
        return { right: now.runner.x < art.x, jump: !now.runner.air && Math.abs(now.runner.x - art.x) < 6 };
      },
      40,
    );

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

  it('lays the village out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) =>
      createPlay(levelOf(FIXTURES.guardian.figures), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(1296);
  });

  it('draws every moment of a run through the village', () => {
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = stiltVillageRoute();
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
