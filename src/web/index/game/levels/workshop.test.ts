import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_CASES, FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { storyLevels } from '../../storyLevels';
import { createPlay, type Play, resizePlay } from '../engine';
import { driven, playLevel } from '../playLevel';
import { beaconsRoute } from './beaconsRoute';
import { type WorkshopLevel, workshop } from './workshop';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const levelOf = (figures: StoryFigures) => {
  const story = storyLevels(figures, CONTEXT).find(({ id }) => id === 'achievements');
  if (!story) throw new Error('no achievements level');
  return workshop(story);
};

const toasts = (play: Play) => play.events.flatMap((event) => (event.kind === 'toast' ? [event.text] : []));

const state = (level: WorkshopLevel) => ({
  lit: level.loot.filter(({ on }) => on).length,
  counted: level.counted,
  charge: level.core?.charge ?? null,
  named: level.core?.named ?? null,
  done: level.done,
});

describe('The workshop', () => {
  it.each([
    ['journey', ACHIEVEMENT_CASES.journey, 7, 3],
    ['single', ACHIEVEMENT_CASES.single, 1, null],
    ['topTier', ACHIEVEMENT_CASES.topTier, 1, 5],
    ['levelOnly', ACHIEVEMENT_CASES.levelOnly, 0, 2],
    ['firstLevel', ACHIEVEMENT_CASES.firstLevel, 1, 1],
    ['outranked', ACHIEVEMENT_CASES.outranked, 1, 5],
    ['podium', ACHIEVEMENT_CASES.podium, 4, null],
    ['selfManaged', ACHIEVEMENT_CASES.selfManaged, 8, null],
    ['many', ACHIEVEMENT_CASES.many, 20, null],
  ] as const)(
    'lights every reactor of the %s year on a scripted run, charges the contributor reactor and beams out',
    (_, figures, reactors, tier) => {
      const level = levelOf(figures);
      const play = playLevel(level, beaconsRoute(), 60);

      expect({ reactors: level.loot.length, ...state(level), beamedOut: play.beamedOut }).toEqual({
        reactors,
        lit: reactors,
        counted: reactors,
        charge: tier,
        named: tier === null ? null : true,
        done: true,
        beamedOut: true,
      });
    },
  );

  it('names each achievement as its reactor lights: the unranked with their count, then rising to the rarest', () => {
    const play = playLevel(levelOf(ACHIEVEMENT_CASES.journey), beaconsRoute(), 60);

    expect(toasts(play)).toEqual([
      'Fast review! 37x',
      'Great mentor 12x',
      'Merge streak 7x',
      'Bug squasher 4x',
      'Docs hero',
      'Hackathon Second Place · epic',
      'Notable Contributor · legendary',
      'Level 3 Contributor · rare',
    ]);
  });

  it('leaves the contributor level to the contributor reactor, with no reactor of its own in the row', () => {
    const { loot } = createPlay(levelOf(ACHIEVEMENT_CASES.journey)).level as WorkshopLevel;

    expect(loot.filter(({ label }) => label.startsWith('Level 3 Contributor'))).toEqual([]);
  });

  it('draws the journey’s own emblems on gitlab.com, and a generated one for every other achievement', () => {
    const drawn = (figures: StoryFigures, name: string) => {
      const { loot } = createPlay(levelOf(figures)).level as WorkshopLevel;
      const cells = loot.find(({ label }) => label.startsWith(name))?.cells ?? [];
      return Array.from({ length: cells.length / 7 }, (_, row) =>
        cells
          .slice(row * 7, row * 7 + 7)
          .map((on) => (on ? '#' : '.'))
          .join(''),
      );
    };

    expect(drawn(ACHIEVEMENT_CASES.journey, 'Notable Contributor')).toEqual([
      '...#...',
      '...#...',
      '#######',
      '.#####.',
      '..###..',
      '.##.##.',
      '.#...#.',
    ]);
    expect(drawn(ACHIEVEMENT_CASES.podium, 'Hackathon First Place')).toHaveLength(9);
    expect(drawn(ACHIEVEMENT_CASES.selfManaged, 'Notable Contributor')).not.toEqual(
      drawn(ACHIEVEMENT_CASES.journey, 'Notable Contributor'),
    );
  });

  it('flares a legendary reactor as it lights, and no other', () => {
    const level = levelOf(ACHIEVEMENT_CASES.journey);
    const play = createPlay(level);
    const flared = new Set<string>();
    driven(play, beaconsRoute(), 60, (now) => {
      for (const { label, flare } of level.loot) if (flare > 0) flared.add(label);
      return now.level.done;
    });

    expect([...flared]).toEqual(['Notable Contributor · legendary']);
  });

  it('gives no rarity off gitlab.com, where the contributor level is one more reactor', () => {
    const { loot } = createPlay(levelOf(ACHIEVEMENT_CASES.selfManaged)).level as WorkshopLevel;

    expect(loot.map(({ rarity }) => rarity)).toEqual(Array.from({ length: 8 }, () => null));
    expect(loot.map(({ label }) => label)).toContain('Level 3 Contributor');
  });

  it('names no unranked achievement in a full room, where the toasts would pile up', () => {
    const play = playLevel(levelOf(ACHIEVEMENT_CASES.many), beaconsRoute(), 60);

    expect(toasts(play)).toEqual([]);
  });

  it('stands a level held from an earlier year as a reactor already charged, with no toast of its own', () => {
    const level = levelOf(ACHIEVEMENT_CASES.carried);
    const play = playLevel(level, beaconsRoute(), 60);

    expect({ tier: level.tier, held: level.held, ...state(level), beamedOut: play.beamedOut }).toEqual({
      tier: null,
      held: 3,
      lit: 2,
      counted: 2,
      charge: 3,
      named: true,
      done: true,
      beamedOut: true,
    });
    expect(toasts(play)).toEqual(['Fast review! 6x', 'Notable Contributor · legendary']);
  });

  it('has the held level charged before the runner moves', () => {
    const level = levelOf(ACHIEVEMENT_CASES.carried);
    createPlay(level);

    expect(state(level)).toMatchObject({ lit: 0, charge: 3, named: true, done: false });
  });

  it('draws no contributor reactor off gitlab.com', () => {
    expect(createPlay(levelOf(ACHIEVEMENT_CASES.selfManaged)).level).toMatchObject({ core: null, tier: null });
  });

  it('sets the reactors closer together past eight, so a full room stays a short run', () => {
    const gap = (figures: StoryFigures) => {
      const { loot } = createPlay(levelOf(figures)).level as WorkshopLevel;
      return (loot[1]?.x ?? 0) - (loot[0]?.x ?? 0);
    };

    expect({ eight: gap(ACHIEVEMENT_CASES.journey), twenty: gap(ACHIEVEMENT_CASES.many) }).toEqual({
      eight: 96,
      twenty: 72,
    });
  });

  it('starts over on Restart, every reactor dark and the contributor reactor empty', () => {
    const level = levelOf(ACHIEVEMENT_CASES.journey);
    const play = createPlay(level);
    driven(play, beaconsRoute(), 60, (now) => now.level.done);
    expect(state(level)).toMatchObject({ lit: 7, charge: 3, done: true });
    driven(play, () => ({ restart: true }), 0.05);

    expect({ x: play.runner.x, ...state(level) }).toEqual({
      x: level.geometry.spawn.x,
      lit: 0,
      counted: 0,
      charge: 0,
      named: false,
      done: false,
    });
  });

  it('lays the room out again on a resize, as every level does', () => {
    const level = levelOf(ACHIEVEMENT_CASES.journey);
    const play = createPlay(level, { view: { W: 480, H: 300 } });
    resizePlay(play, { W: 640, H: 360 });

    expect({ reactors: level.loot.length, PY: level.geometry.PY }).toEqual({ reactors: 7, PY: Math.round(360 * 0.72) });
  });
});
