import { describe, expect, it } from 'vitest';
import { placed } from '../testing/stage';
import { WHITE } from './palette';
import { type CellTarget, type FrameStage, stageGeometry } from './stage';
import { discLayout } from './stageLayouts';
import { blendCells, type Landing, landingOf, leadAt, stagger, threadOf } from './stageTween';

const cell = (x: number, y: number, overrides: Partial<CellTarget> = {}): CellTarget => ({
  x,
  y,
  scale: 1,
  alpha: 1,
  colour: [100, 100, 100],
  ...overrides,
});

describe('the cells’ tween', () => {
  const from = [cell(0, 0), cell(5, 5), cell(-3, 2)];
  const to = [cell(2, 0, { colour: [200, 0, 0] }), cell(-5, 5), cell(-3, -2, { alpha: 0 })];

  it('holds the last frame’s layout before the cells arrive, and the new one once they have', () => {
    expect(blendCells(from, to, 0, [])).toEqual(from);
    expect(blendCells(from, to, 1, [])).toEqual(to);
  });

  it('arrives sooner for a frame that hurries its cells, done by the time the rest are under halfway', () => {
    expect(blendCells(from, to, 0.39, [], 2.6)).toEqual(to);
    expect(blendCells(from, to, 0.39, [])).not.toEqual(to);
  });

  it('staggers each cell by a fixed amount of its own, the same in both scroll directions', () => {
    expect(stagger(1)).toBe(stagger(1));
    expect(new Set([0, 1, 2, 3].map(stagger)).size).toBe(4);
    expect(Math.max(...Array.from({ length: 400 }, (_, index) => stagger(index)))).toBeLessThan(0.3);
    const [early, late] = [1, 2].sort((a, b) => stagger(a) - stagger(b)) as [number, number];
    const halfway = blendCells(from, to, 0.5, []);
    const share = (index: number) =>
      Math.hypot((halfway[index]?.x ?? 0) - (from[index]?.x ?? 0), (halfway[index]?.y ?? 0) - (from[index]?.y ?? 0)) /
      Math.hypot((to[index]?.x ?? 0) - (from[index]?.x ?? 0), (to[index]?.y ?? 0) - (from[index]?.y ?? 0));
    expect(share(early)).toBeGreaterThan(share(late));
  });

  it('grows the cells out of the centre when no frame before laid them out', () => {
    expect(blendCells(undefined, to, 0, [])).toEqual(
      to.map(({ colour }) => cell(0, 0, { scale: 0, alpha: 0, colour })),
    );
  });
});

const stageOf = (overrides: Partial<FrameStage>): FrameStage => ({
  label: '',
  side: 'right',
  cells: { count: 3, perCell: 1 },
  place: discLayout(3),
  ...overrides,
});

const WIDE = stageGeometry(1440, 900);

describe('the lead block', () => {
  it('lands on the settled position and colour of the cell its frame names', () => {
    const stage = stageOf({ lead: 2 });
    const [, , third] = placed(stage);
    expect(landingOf(stage, placed(stage), WIDE)).toEqual({ x: third?.x, y: third?.y, colour: third?.colour });
  });

  it('lands in white on a point its frame names beside the cells', () => {
    const stage = stageOf({ lead: { x: 4, y: -2 } });
    expect(landingOf(stage, placed(stage), WIDE)).toEqual({ x: 4, y: -2, colour: WHITE });
  });

  it('lands in white where its frame works out from the screen, for a point pinned to the page’s chrome', () => {
    const stage = stageOf({ lead: ({ width, unit }) => ({ x: width / unit, y: -1 }) });
    expect(landingOf(stage, placed(stage), WIDE)).toEqual({ x: 1440 / WIDE.unit, y: -1, colour: WHITE });
  });

  it('rests at the centre when a year with no merged work leaves no cell to land on', () => {
    const stage = stageOf({ lead: 0, cells: { count: 0, perCell: 1 }, place: discLayout(0) });
    expect(landingOf(stage, [], WIDE)).toEqual({ x: 0, y: 0, colour: WHITE });
  });

  it('is off the stage in a frame that names nothing to land on', () => {
    expect(landingOf(stageOf({}), [], WIDE)).toBeUndefined();
    expect(landingOf(undefined, [], WIDE)).toBeUndefined();
  });

  const home: Landing = { x: 0, y: 0, colour: [0, 0, 0] };
  const away: Landing = { x: 10, y: 0, colour: [255, 255, 255] };

  it('hops from the last landing to the next along a curve', () => {
    expect(leadAt(home, away, 0, 3)).toMatchObject({ x: 0, y: 0, alpha: 1 });
    expect(leadAt(home, away, 1, 3)).toMatchObject({ x: 10, y: 0, alpha: 1 });
    const midway = leadAt(home, away, 0.5, 3);
    expect(Math.abs(midway?.y ?? 0)).toBeGreaterThan(0.5);
  });

  it('is always a square a little larger than a cell, tinted toward white, with a dark core drawn by the stage', () => {
    const lead = leadAt(home, away, 0, 3);
    const fromWhite = (colour: readonly number[]) =>
      Math.hypot(...colour.map((value, index) => value - (WHITE[index] ?? 0)));
    expect(lead?.size).toBe(1.2);
    expect(fromWhite(lead?.colour ?? home.colour)).toBeLessThan(fromWhite(home.colour));
  });

  it('trails a short tail of itself only while it moves', () => {
    expect(leadAt(home, away, 0, 3)?.tail).toEqual([]);
    expect(leadAt(home, away, 0.5, 3)?.tail).toHaveLength(4);
    expect(leadAt(home, away, 1, 3)?.tail).toEqual([]);
  });

  it('settles a ring round itself, pulsing once as it lands', () => {
    expect(leadAt(home, away, 0, 3)?.ring).toBeCloseTo(0.2);
    expect(leadAt(home, away, 1, 3)?.ring).toBeCloseTo(0.6);
    expect(leadAt(home, away, 0.5, 3)?.pulse).toBeUndefined();
    expect(leadAt(home, away, 0.93, 3)?.pulse).toEqual({ size: expect.closeTo(3.48), alpha: expect.closeTo(0.35) });
    expect(leadAt(home, away, 1, 3)?.pulse).toBeUndefined();
  });

  it('fades in where it lands when the frame before had it off the stage, and out where it was when the next has', () => {
    expect(leadAt(undefined, away, 0, 3)).toMatchObject({ x: 10, alpha: 0, tail: [] });
    expect(leadAt(undefined, away, 1, 3)).toMatchObject({ x: 10, alpha: 1 });
    expect(leadAt(home, undefined, 1, 3)).toMatchObject({ x: 0, alpha: 0 });
    expect(leadAt(undefined, undefined, 0.5, 3)).toBeUndefined();
  });

  describe('leaves a dotted thread of its hops', () => {
    const landings: (Landing | undefined)[] = [undefined, home, away, { ...home, y: 10 }, { ...away, y: 10 }];

    it('drawing the current hop as far as the lead has come', () => {
      const [current] = threadOf(landings, 2, 0.5, 20);
      expect(current?.alpha).toBe(0.3);
      expect(current?.dots.length).toBeGreaterThan(1);
      expect(current?.dots.length).toBeLessThan(threadOf(landings, 2, 1, 20)[0]?.dots.length ?? 0);
    });

    it('keeping each earlier hop whole, fainter the further back it was', () => {
      const thread = threadOf(landings, 4, 1, 20);
      expect(thread.map(({ alpha }) => alpha)).toEqual([
        0.3,
        expect.closeTo(0.26 * 0.62),
        expect.closeTo(0.26 * 0.62 ** 2),
      ]);
    });

    it('leaving out hops into or out of a frame without the lead', () => {
      expect(threadOf(landings, 1, 1, 20)).toEqual([]);
    });
  });
});
