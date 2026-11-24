import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { createPlay, type Play } from '../engine';
import { playLevel } from '../playLevel';
import { type CampStory, camp } from './camp';
import { campRoute } from './campRoute';

const story = (count: number, lit: number, here: number, per = 1, sign = 'gitlab-rebased'): CampStory => ({
  id: 'camp',
  name: 'Camp',
  sign,
  objects: { blocks: { per, count, lit } },
  copy: { arrival: { headline: [], body: [] }, counter: { total: here, unit: 'lit here' } },
});

const SHAPES = {
  minimum: story(1, 1, 1, 1, 'handbook'),
  sparse: story(21, 8, 8, 1, 'gitlab-docs'),
  maximum: story(28, 12, 590, 50, 'frontend-platform-design-system-component-library-migration-tooling'),
  guardian: story(34, 18, 18),
  mentor: story(33, 18, 35, 2, 'gitlab'),
  engine: story(26, 12, 114, 10, 'gitaly'),
  pioneer: story(30, 14, 27, 2, 'gitlab-ui'),
  refactorer: story(27, 15, 29, 2, 'gitlab'),
  artisan: story(45, 20, 20, 1, 'gitlab-runner'),
  privateCamp: story(34, 34, 34, 1, ''),
  atTheCeiling: story(48, 48, 48),
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

describe('Camp', () => {
  it.each(Object.entries(SHAPES))(
    'lights the fire, every block of the top project and takes the key on a scripted run (%s)',
    (_, shape) => {
      const level = camp(shape);
      const play = playLevel(level, campRoute(), 40);

      expect({
        fire: level.fire.on,
        lit: level.blocks.filter((block) => block.on).length,
        collected: level.geometry.collectible?.got,
        done: level.done,
        beamedOut: play.beamedOut,
      }).toEqual({ fire: true, lit: shape.objects?.blocks?.lit, collected: true, done: true, beamedOut: true });
      expect(toasts(play)).toEqual(['Camp made', 'Camp key · 1 of 8']);
    },
  );

  it('counts the top project’s changes up as its blocks light, from none before the fire', () => {
    const level = camp(SHAPES.mentor);
    const counts: number[] = [];
    playLevel(
      level,
      (now) => {
        if (counts.at(-1) !== now.level.counted) counts.push(now.level.counted ?? -1);
        return campRoute()(now);
      },
      40,
    );

    expect(counts[0]).toBe(0);
    expect(counts.at(-1)).toBe(35);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
  });

  it('builds the cabin twelve blocks a row, the door column left clear', () => {
    const level = camp(SHAPES.artisan);
    level.layout(300);

    expect(level.blocks.map(({ q, r }) => `${r}:${q}`).slice(10, 14)).toEqual(['0:11', '0:12', '1:0', '1:1']);
    expect(level.blocks.some(({ q }) => q === 6)).toBe(false);
    expect(level.hut.h).toBe(4 * 7 + 8);
  });

  it.each([
    ['', [], 36, 10],
    ['handbook', ['HANDBOOK'], 37, 10],
    [
      'frontend-platform-design-system-component-library-migration-tooling',
      ['FRONTEND-PLATFORM-', 'DESIGN-SYSTEM-', 'COMPONENT-LIBRARY-', 'MIGRATION-TOOLING'],
      80,
      28,
    ],
    ['a'.repeat(25), ['A'.repeat(20), 'AAAAA'], 84, 16],
    ['gitlab-runner', ['GITLAB-RUNNER'], 58, 10],
    ['Déjà vu 🔥 café_2.0', ['DEJA VU  CAFE_2.0'], 72, 10],
  ])('grows the sign for %j left from the fire and up, twenty characters a line', (sign, lines, w, h) => {
    const level = camp({ ...SHAPES.guardian, sign });
    level.layout(300);

    expect(level.board).toEqual({
      x: level.hut.x - 50 - w,
      y: level.geometry.PY - 26 - h,
      w,
      h,
      lines,
    });
  });

  it('keeps the blocks that went elsewhere dark', () => {
    const level = camp(SHAPES.guardian);
    playLevel(level, campRoute(), 40);

    expect(level.blocks.filter((block) => block.on).map(({ i }) => i)).toEqual([...Array(18).keys()]);
  });

  it('lays the camp out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) => createPlay(camp(SHAPES.guardian), { view: { W, H: 300 } }).level.geometry;
    const narrow = placed(480);

    expect(placed(900)).toEqual(narrow);
    expect(narrow.LW).toBe(816);
  });

  it('draws every moment of a run, the camp built once', () => {
    const { play, builds } = drawnRun(camp(SHAPES.guardian), campRoute(), 40);

    expect({ beamedOut: play.beamedOut, builds }).toEqual({ beamedOut: true, builds: 1 });
  });
});
