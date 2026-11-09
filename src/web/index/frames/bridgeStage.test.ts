import { describe, expect, it } from 'vitest';
import { marksOf } from '../../testing/stage';
import { EDGE_CASES, FIXTURES } from '../figureFixtures';
import { stageAt } from '../stage';
import { bridgeOf, bridgeStage, plankUnder } from './bridgeStage';

const keyOf = (totalMergedMRs: number, mobile: boolean) => stageAt(bridgeStage({ totalMergedMRs }), mobile)?.key?.lines;

describe('the bridge’s planks', () => {
  it.each([
    [1, false, 1, 'One plank = one merged change'],
    [39, false, 39, 'One plank = one merged change'],
    [40, false, 40, 'One plank = one merged change'],
    [41, false, 21, 'One plank = 2 merged changes'],
    [16, true, 16, 'One plank = one merged change'],
    [17, true, 9, 'One plank = 2 merged changes'],
    [81, false, 17, 'One plank = 5 merged changes'],
    [1362, false, 28, 'One plank = 50 merged changes'],
    [2001, false, 21, 'One plank = 100 merged changes'],
    [250_000, true, 13, 'One plank = 20,000 merged changes'],
  ])('lays %i merged changes (mobile: %s) as %i planks, keyed “%s”', (merged, mobile, planks, key) => {
    expect(bridgeOf(merged, mobile).planks).toHaveLength(planks);
    expect(keyOf(merged, mobile)).toEqual([key]);
  });
});

describe('the bridge', () => {
  it.each([
    [1, false],
    [2, false],
    [15, false],
    [40, false],
    [41, false],
    [1362, false],
    [16, true],
    [17, true],
  ])('lays %i merged changes (mobile: %s) end to end across the river, ending at the room', (merged, mobile) => {
    const { planks, river } = bridgeOf(merged, mobile);
    planks.forEach((plank, index) => {
      expect(plank.rows).toBeGreaterThanOrEqual(1);
      const before = planks[index - 1];
      if (before) expect(plank.top).toBe(before.top + before.rows);
    });
    const last = planks.at(-1);
    const bottom = last ? last.top + last.rows : 0;
    expect(bottom).toBeLessThan(0);
    expect(bottom).toBeGreaterThan(-5);
    expect(planks[0]?.top).toBeLessThan(river.top);
    expect(bottom).toBeGreaterThan(river.top + river.rows);
  });

  it('keeps the bridge and river well below the previous room', () => {
    for (const mobile of [false, true]) {
      const { planks, river } = bridgeOf(250_000, mobile);
      expect(Math.min(planks[0]?.top ?? 0, river.top)).toBeGreaterThan(-70);
    }
  });

  it('asks the road to run straight across the whole bridge', () => {
    for (const mobile of [false, true]) {
      const { planks } = bridgeOf(250_000, mobile);
      expect(bridgeStage({ totalMergedMRs: 250_000 }).straight).toBeGreaterThanOrEqual(-(planks[0]?.top ?? 0));
    }
  });

  it('widens the planks once each stands for a batch, and again past 200', () => {
    expect(bridgeOf(40, false).width).toBe(6);
    expect(bridgeOf(41, false).width).toBe(8);
    expect(bridgeOf(201, false).width).toBe(10);
  });

  it('lights the planks behind the lead block and flashes the one under it', () => {
    const { planks } = bridgeOf(4, false);
    const [first, second] = planks;
    if (!first || !second) throw new Error('no planks');
    const states = (head: number) => planks.map((plank) => plankUnder(plank, head));
    expect(states(-110)).toEqual(['ahead', 'ahead', 'ahead', 'ahead']);
    expect(states(first.top + 0.5)).toEqual(['under', 'ahead', 'ahead', 'ahead']);
    expect(states(second.top + 0.5)).toEqual(['behind', 'under', 'ahead', 'ahead']);
    expect(states(0)).toEqual(['behind', 'behind', 'behind', 'behind']);
  });

  it('shows the river with no bridge and no key with nothing merged', () => {
    const stage = bridgeStage(EDGE_CASES.nothingMerged);
    expect(bridgeOf(0, false).planks).toEqual([]);
    expect(stageAt(stage, false)?.key).toBeUndefined();
    expect(stageAt(stage, true)?.key).toBeUndefined();
    expect(marksOf(stage)).not.toEqual([]);
  });

  it('flows the river as time passes, so it holds still when time does', () => {
    const stage = bridgeStage(FIXTURES.maximum.figures);
    expect(marksOf(stage, { time: 0 })).not.toEqual(marksOf(stage, { time: 2 }));
  });
});

describe('the bridge’s focus', () => {
  it('rests the lead block on the road, on the last plank laid, lit under it', () => {
    const stage = bridgeStage({ totalMergedMRs: 23 });
    for (const mobile of [false, true]) {
      const focus = stageAt(stage, mobile)?.focus?.({});
      const last = bridgeOf(23, mobile).planks.at(-1);
      expect(focus?.road).toBe(true);
      expect(focus?.x).toBe(0);
      if (!last || !focus) throw new Error('no plank to rest on');
      expect(plankUnder(last, focus.y)).toBe('under');
    }
  });

  it('rests on the river where no plank is laid yet', () => {
    const focus = bridgeStage({ totalMergedMRs: 0 }).focus?.({});
    expect(focus?.road).toBe(true);
    expect(focus?.y).toBeLessThan(0);
  });
});
