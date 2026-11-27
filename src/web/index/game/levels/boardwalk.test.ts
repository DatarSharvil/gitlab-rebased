import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { toasts } from '../../../testing/toasts';
import { createPlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { type BoardwalkLevel, type BoardwalkStory, boardwalk } from './boardwalk';
import { boardwalkRoute } from './boardwalkRoute';

const storyOf = (total: number, per: number, monthLines: number[]): BoardwalkStory => ({
  id: 'boardwalk',
  name: 'Boardwalk',
  objects: { planks: { per, count: Math.ceil(total / per), monthLines } },
  copy: { arrival: { headline: [], body: [] }, counter: { total, unit: 'planks laid' } },
});

const SHAPES = {
  'a single merge': storyOf(1, 1, []),
  'a sparse year': storyOf(21, 1, [1, 3, 4, 6, 11, 14, 15, 17, 18, 20]),
  'a guardian’s year': storyOf(34, 1, [2, 5, 13, 17, 20, 22, 23, 26, 30, 32, 33]),
  'the maximum year': storyOf(1362, 25, [5, 9, 17, 22, 26, 30, 34, 38, 43, 48, 52]),
};

describe('Boardwalk', () => {
  it.each(Object.entries(SHAPES))(
    'lays every plank, takes the Loose plank and beams out from the pad, for %s',
    (_, story) => {
      const level = boardwalk(story);
      const play = playLevel(level, boardwalkRoute(), 40);

      expect({
        laid: level.planks.filter((plank) => plank.t >= 1).length,
        counted: level.counted,
        collected: play.level.geometry.collectible?.got,
        done: play.level.done,
        beamedOut: play.beamedOut,
      }).toEqual({
        laid: story.objects?.planks?.count,
        counted: story.copy.counter?.total,
        collected: true,
        done: true,
        beamedOut: true,
      });
      expect(toasts(play).sort()).toEqual(['Boardwalk laid', 'Loose plank · 1 of 8']);
    },
  );

  it('raises each plank out of the water just ahead of the runner, and counts the changes as they rise', () => {
    const level = boardwalk(SHAPES['the maximum year']);
    const play = createPlay(level);
    driven(play, boardwalkRoute(), 40, (now) => (now.level as BoardwalkLevel).planks.filter((p) => p.on).length >= 10);

    expect(level.planks.filter((plank) => plank.on)).toHaveLength(10);
    expect(level.planks.every((plank) => plank.on === plank.x - 46 < play.runner.x)).toBe(true);
    expect(level.counted).toBe(250);
  });

  it('names the month that ends at each lamp as the runner lays it, and keeps the name pinned there', () => {
    const lines = [1, 3, 4, 6, 11, 14, 15, 17, 18, 20];
    const monthLabels = lines.map((line) => `Month ${line} · ${line} changes`);
    const story = storyOf(21, 1, lines);
    const level = boardwalk({ ...story, objects: { planks: { per: 1, count: 21, monthLines: lines, monthLabels } } });
    const play = playLevel(level, boardwalkRoute(), 40);

    expect(toasts(play).filter((said) => said.startsWith('Month'))).toEqual(monthLabels);
    expect(play.labels.map(({ id, text }) => ({ id, text }))).toEqual(
      lines.map((line, k) => ({ id: `month-${line - 1}`, text: monthLabels[k] })),
    );
  });

  it('links each month it names to the list the story gives it, and leaves a month with none unlinked', () => {
    const lines = [1, 3, 4];
    const monthLabels = ['Jan · 1 change', 'Feb · 2 changes', 'Mar · 1 change'];
    const monthHrefs = ['https://gitlab.example/groups/a/-/merge_requests?jan', null, 'https://gitlab.example/mar'];
    const story = storyOf(5, 1, lines);
    const level = boardwalk({
      ...story,
      objects: { planks: { per: 1, count: 5, monthLines: lines, monthLabels, monthHrefs } },
    });
    const play = playLevel(level, boardwalkRoute(), 40);

    expect(play.labels.map(({ text, href }) => [text, href ?? null])).toEqual(
      monthLabels.map((label, k) => [label, monthHrefs[k]]),
    );
  });

  it('hangs a lamp at each month line and leaves a gap there to jump', () => {
    const story = SHAPES['a guardian’s year'];
    const level = boardwalk(story);
    level.layout(300);
    const { planks } = level;
    const step = (i: number) => (planks[i + 1]?.x ?? 0) - (planks[i]?.x ?? 0);

    expect(level.lamps.map((lamp) => lamp.i + 1)).toEqual(story.objects?.planks?.monthLines);
    expect(level.lamps.map((lamp) => step(lamp.i) - step(0))).toEqual(level.lamps.map(() => 34));
  });

  it('puts a runner who walks into a gap back on the last plank that has risen', () => {
    const level = boardwalk(SHAPES['a guardian’s year']);
    let fell = false;
    const play = playLevel(
      level,
      (now) => {
        fell ||= now.level.fall > 0;
        return fell ? {} : { right: true };
      },
      12,
    );
    const second = level.planks[1];

    expect(toasts(play)).toContain('Into the water');
    expect({ x: play.runner.x, y: play.runner.y, air: play.runner.air }).toEqual({
      x: (second?.x ?? 0) + (second?.w ?? 0) - 10,
      y: play.level.geometry.PY,
      air: 0,
    });
  });

  it('starts over on Restart, every plank back under the water but the one beside the spawn', () => {
    const level = boardwalk(SHAPES['a guardian’s year']);
    const play = createPlay(level);
    driven(play, boardwalkRoute(), 6);
    expect(level.counted).toBeGreaterThan(1);
    driven(play, () => ({ restart: true }), 0.05);

    expect({
      on: level.planks.filter((plank) => plank.on).length,
      counted: level.counted,
      done: play.level.done,
    }).toEqual({
      on: 1,
      counted: 1,
      done: false,
    });
  });

  it('bakes each plank into the drawn boardwalk as it lands', () => {
    const level = boardwalk(SHAPES['a guardian’s year']);
    drawnRun(level, boardwalkRoute(), 40);

    expect(level.planks.every((plank) => plank.baked)).toBe(true);
  });
});
