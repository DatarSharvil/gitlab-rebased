import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { counterLine } from '../../levelCopy';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay, type Play } from '../engine';
import { driven, playLevel } from '../playLevel';
import { glowWater } from './glowWater';
import { glowWaterRoute } from './glowWaterRoute';

const context = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const storyOf = (figures: StoryFigures) => {
  const story = storyLevels(figures, context).find(({ id }) => id === 'glow-water');
  if (!story) throw new Error('Glow water is not in the run');
  return story;
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const SHAPES = { ...FIXTURES, nothingMerged: { figures: EDGE_CASES.nothingMerged } };

describe('Glow water', () => {
  it('draws every moment of the marsh, built once', () => {
    const { play } = drawnRun(glowWater(storyOf(FIXTURES.guardian.figures)), glowWaterRoute(), 40);

    expect({ beamedOut: play.beamedOut, built: play.level.built?.mid !== undefined }).toEqual({
      beamedOut: true,
      built: true,
    });
  });

  it.each(Object.entries(SHAPES))(
    'lights every bud for %s, takes the lily and beams out from the pad',
    (_, { figures }) => {
      const story = storyOf(figures);
      const level = glowWater(story);
      const play = playLevel(level, glowWaterRoute(), 60);

      expect({
        lit: level.buds.filter((bud) => bud.on).length,
        counter: counterLine(story.copy.counter, level.counted ?? 0),
        collected: level.geometry.collectible?.got,
        done: level.done,
        beamedOut: play.beamedOut,
      }).toEqual({
        lit: story.place?.glow?.buds.length,
        counter: counterLine(story.copy.counter, figures.activeDays),
        collected: true,
        done: true,
        beamedOut: true,
      });
      expect(toasts(play).sort()).toEqual(['Glow lily · 1 of 8', 'Glow water lit']);
    },
  );

  it('counts the days lit as the visor finds the buds, a bundle at a time', () => {
    const story = storyOf(FIXTURES.maximum.figures);
    const level = glowWater(story);
    const play = createPlay(level);
    driven(play, glowWaterRoute(), 60, (now) => now.runner.x > level.geometry.LW * 0.3);

    expect(level.counted).toBeGreaterThan(0);
    expect(level.counted).toBeLessThan(105);
    expect(level.counted).toBe(level.buds.filter((bud) => bud.on).length * 2);
    expect(level.done).toBe(false);
  });

  it('burns the streak’s buds coral and every other bud mint', () => {
    const level = glowWater(storyOf(FIXTURES.sparse.figures));
    createPlay(level);

    expect(level.buds.map(({ strk }) => strk)).toEqual([true, true, true, true, true, true, false, false]);
  });

  it('puts a runner who falls through a break back on the causeway before it', () => {
    const level = glowWater(storyOf(FIXTURES.guardian.figures));
    const route = glowWaterRoute();
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        if (fell) return {};
        return now.runner.x < (level.breaks[1]?.x ?? 0) - 30 ? route(now) : { right: true };
      },
      20,
    );

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y, air: play.runner.air }).toEqual({
      x: (level.breaks[1]?.x ?? 0) - 10,
      y: level.geometry.PY,
      air: 0,
    });
  });

  it('lays the marsh out from the 480 pixel reference width, whatever the width of the screen', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    const placed = (W: number) => {
      const level = glowWater(story);
      createPlay(level, { view: { W, H: 300 } });
      return { geometry: level.geometry, buds: level.buds.map(({ x, y }) => ({ x, y })) };
    };
    const narrow = placed(480);

    expect(placed(900)).toEqual(narrow);
    expect(narrow.geometry.LW).toBe(1200);
  });
});
