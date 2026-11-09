import { describe, expect, it } from 'vitest';
import { dotsOf, focusAt, marksOf, nearest, SETTLED_MOMENT } from '../../testing/stage';
import { FIXTURES } from '../figureFixtures';
import { ROAD_LEVEL } from '../road';
import { ART, type StageMark, type StageMoment } from '../stage';
import { gemsFor, gemUnit, mineStage } from './mineStage';

const mineOf = (contributions: number) => mineStage({ contributions });

const gemMarksOf = (contributions: number, moment: Partial<StageMoment> = {}): StageMark[] =>
  mineOf(contributions)
    .marks?.({ ...SETTLED_MOMENT, ...moment })
    .filter((mark) => mark.kind === 'pixels') ?? [];

const reach = (mark: StageMark) => {
  if (mark.kind !== 'pixels') return [mark.x, mark.x, mark.y, mark.y];
  const xs = mark.pixels.map(({ x }) => mark.x + x * ART);
  const ys = mark.pixels.map(({ y }) => mark.y + y * ART);
  return [Math.min(...xs), Math.max(...xs) + ART, Math.min(...ys), Math.max(...ys) + ART];
};

describe('gemUnit', () => {
  it('counts one contribution a gem up to 99, then the smallest round batch that keeps to 99 gems', () => {
    expect(gemUnit(1)).toBe(1);
    expect(gemUnit(99)).toBe(1);
    expect(gemUnit(100)).toBe(2);
    expect(gemUnit(198)).toBe(2);
    expect(gemUnit(199)).toBe(5);
    expect(gemUnit(990)).toBe(10);
    expect(gemUnit(991)).toBe(20);
    expect(gemUnit(4_950)).toBe(50);
    expect(gemUnit(250_000)).toBe(5_000);
  });
});

describe('the mine’s stage', () => {
  it('loads the cart with a gem a contribution, keyed one to one, up to 99', () => {
    expect(gemsFor(99)).toHaveLength(99);
    expect(gemMarksOf(99)).toHaveLength(99);
    expect(mineOf(99).key?.lines).toEqual(['1 gem = 1 contribution']);
  });

  it('loads a gem a round batch past 99, never more than 99 gems', () => {
    expect(gemsFor(100)).toHaveLength(50);
    expect(mineOf(100).key?.lines).toEqual(['1 gem = 2 contributions']);
    expect(gemsFor(12_345)).toHaveLength(62);
    expect(mineOf(12_345).key?.lines).toEqual(['1 gem = 200 contributions']);
    expect(mineOf(250_000).key?.lines).toEqual(['1 gem = 5,000 contributions']);
  });

  it('leaves the cart standing empty and unkeyed for a year with no contributions', () => {
    const stage = mineOf(0);
    expect(gemsFor(0)).toEqual([]);
    expect(gemMarksOf(0)).toEqual([]);
    expect(stage.key).toBeUndefined();
    expect(stage.label).toBe('An empty mine cart on its rail, no gems yet');
    expect(marksOf(stage).length).toBeGreaterThan(0);
  });

  it('heaps the gems bottom up without two sharing a spot', () => {
    const gems = gemsFor(99);
    expect(new Set(gems.map(({ x, y }) => `${x},${y}`)).size).toBe(99);
    const lowest = Math.max(...gems.map(({ y }) => y));
    expect(gemsFor(15).every(({ y }) => y === lowest)).toBe(true);
  });

  it('drops the gems in as the room arrives', () => {
    expect(gemMarksOf(40, { arrive: 0 })).toHaveLength(0);
    expect(gemMarksOf(40, { arrive: 0.4 }).length).toBeGreaterThan(0);
    expect(gemMarksOf(40, { arrive: 0.4 }).length).toBeLessThan(40);
    expect(gemMarksOf(40, { arrive: 1 })).toHaveLength(40);
  });

  it('labels the haul for a screen reader', () => {
    expect(mineOf(1).label).toBe('A mine cart on its rail holding 1 gem');
    expect(mineOf(12_345).label).toBe('A mine cart on its rail holding 62 gems, one for every 200 contributions');
  });

  it('asks for the mine’s ground and a clearing around the cart', () => {
    const stage = mineOf(40);
    expect(stage.ground).toBe('under');
    expect(stage.clearing).toBeDefined();
  });

  it('twinkles over the heap and flickers the lantern while time runs, and stands still at time 0', () => {
    const stage = mineStage(FIXTURES.maximum.figures);
    const at = (time: number) => marksOf(stage, { time });
    const glowAt = (time: number) => at(time).find((mark) => mark.kind === 'glow')?.alpha;
    const times = [0.4, 0.9, 1.3, 2.7];
    expect(times.some((time) => at(time).length > at(0).length)).toBe(true);
    expect(times.some((time) => glowAt(time) !== glowAt(0))).toBe(true);
  });

  it('stays within the room', () => {
    for (const contributions of [0, 1, 40, 99, 12_345]) {
      for (const mark of marksOf(mineOf(contributions), { time: 2.7 })) {
        const [left, right, top, bottom] = reach(mark);
        expect(left).toBeGreaterThanOrEqual(-11);
        expect(right).toBeLessThanOrEqual(11);
        expect(top).toBeGreaterThanOrEqual(-13);
        expect(bottom).toBeLessThanOrEqual(9);
      }
    }
  });
});

describe('the mine’s focus', () => {
  it('rests the lead block on the top gem of the pile', () => {
    for (const contributions of [1, 40, 99, 5000]) {
      const gems = gemsFor(contributions);
      const top = Math.min(...gems.map(({ y }) => y));
      const highest = gems
        .filter(({ y }) => y === top)
        .map(({ x, y }) => ({ x: (x + 1) * ART, y: ROAD_LEVEL + (y + 1) * ART }));
      expect(nearest(focusAt(mineStage({ contributions })), highest)).toBeLessThanOrEqual(ART);
    }
  });

  it('rests on the empty cart when there are no gems', () => {
    const stage = mineStage({ contributions: 0 });
    expect(nearest(focusAt(stage), dotsOf(marksOf(stage)))).toBeLessThanOrEqual(ART);
  });
});
