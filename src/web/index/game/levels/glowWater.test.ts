import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../testing/storyOf';
import { toasts } from '../../../testing/toasts';
import { EDGE_CASES, FIXTURES } from '../../figureFixtures';
import { counterLine } from '../../levelCopy';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { glowWater } from './glowWater';
import { glowWaterRoute } from './glowWaterRoute';

const SHAPES = { ...FIXTURES, nothingMerged: { figures: EDGE_CASES.nothingMerged } };

describe('Glow water', () => {
  it.each(Object.entries(SHAPES))(
    'lights every bud for %s, takes the lily and beams out from the pad',
    (_, { figures }) => {
      const story = storyOf('glow-water', figures);
      const level = glowWater(story);
      const play = playLevel(level, glowWaterRoute(), 60);

      expect({
        lit: level.buds.filter((bud) => bud.on).length,
        counter: counterLine(story.copy.counter, level.counted ?? 0),
        collected: play.level.geometry.collectible?.got,
        done: play.level.done,
        beamedOut: play.beamedOut,
      }).toEqual({
        lit: story.place?.glow?.buds.length,
        counter: counterLine(story.copy.counter, figures.activeDays),
        collected: true,
        done: true,
        beamedOut: true,
      });
      const streak = story.place?.glow?.streak;
      expect(toasts(play).sort()).toEqual([...(streak ? [streak] : []), 'Glow lily · 1 of 8', 'Glow water lit'].sort());
    },
  );

  it('names the streak’s dates as its coral buds light, and keeps the label pinned over them', () => {
    const level = glowWater(storyOf('glow-water', FIXTURES.guardian.figures));
    const play = playLevel(level, glowWaterRoute(), 60);
    const coral = level.buds.filter(({ strk }) => strk).map(({ x }) => x);

    expect(toasts(play)).toContain('Mar 2 – Mar 15 · 14 days');
    expect(play.labels.map(({ id, text }) => ({ id, text }))).toEqual([
      { id: 'streak', text: 'Mar 2 – Mar 15 · 14 days' },
    ]);
    expect(play.labels[0]?.x).toBe((Math.min(...coral) + Math.max(...coral)) / 2);
  });

  it('names no streak too short for the copy to name', () => {
    const figures = { ...FIXTURES.guardian.figures, longestStreak: { days: 2, from: '2026-03-02', to: '2026-03-03' } };
    const play = playLevel(glowWater(storyOf('glow-water', figures)), glowWaterRoute(), 60);

    expect(play.labels).toEqual([]);
  });

  it('counts the days lit as the visor finds the buds, a bundle at a time', () => {
    const story = storyOf('glow-water', FIXTURES.maximum.figures);
    const level = glowWater(story);
    const play = createPlay(level);
    driven(play, glowWaterRoute(), 60, (now) => now.runner.x > play.level.geometry.LW * 0.3);

    expect(level.counted).toBeGreaterThan(0);
    expect(level.counted).toBeLessThan(105);
    expect(level.counted).toBe(level.buds.filter((bud) => bud.on).length * 2);
    expect(play.level.done).toBe(false);
  });

  it('burns the streak’s buds coral and every other bud mint', () => {
    const level = glowWater(storyOf('glow-water', FIXTURES.sparse.figures));
    createPlay(level);

    expect(level.buds.map(({ strk }) => strk)).toEqual([true, true, true, true, true, true, false, false]);
  });

  it('puts a runner who falls through a break back on the causeway before it', () => {
    const level = glowWater(storyOf('glow-water', FIXTURES.guardian.figures));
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
      y: play.level.geometry.PY,
      air: 0,
    });
  });
});
