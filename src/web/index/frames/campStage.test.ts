import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import { BG, INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { ART, type StageMark } from '../stage';
import { campStage, MOST_TREES, pinesAround, treesFor, treeUnit } from './campStage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';

const LONG_NAME = 'frontend-platform-design-system-component-library-migration-tooling';

const campOf = (merged: number, name: string | null = 'gitlab') =>
  campStage({ projectMerges: [{ name, merged }], totalMergedMRs: merged });

const pixelsOf = (merged: number, name: string | null = 'gitlab') =>
  marksOf(campOf(merged, name)).flatMap((mark) => (mark.kind === 'pixels' ? [mark] : []));

const LAMPLIGHT: Rgb = [255, 201, 166];

const isOf = (colour: Rgb, ...others: Rgb[]) => others.some((other) => other.every((v, i) => v === colour[i]));

const treesOf = (merged: number, name: string | null = 'gitlab', moment = {}) =>
  marksOf(campOf(merged, name), moment).flatMap((mark) =>
    mark.kind === 'pixels' && !isOf(mark.colour, TANUKI_ORANGE, INK, BG) ? [mark] : [],
  );

const tentsOf = (merged: number) =>
  pixelsOf(merged).filter((mark) => mark.pixels.some(({ colour }) => isOf(colour, LAMPLIGHT)));

const climbOf = (merged: number, action = 1) =>
  marksOf(campOf(merged), { action }).flatMap((mark) =>
    mark.kind === 'pixels' &&
    isOf(mark.colour, TANUKI_ORANGE) &&
    !mark.pixels.some(({ colour }) => isOf(colour, LAMPLIGHT))
      ? [mark]
      : [],
  );

const reach = (mark: StageMark) => {
  if (mark.kind !== 'pixels') return [mark.x, mark.x, mark.y, mark.y];
  const xs = mark.pixels.map(({ x }) => mark.x + x * ART);
  const ys = mark.pixels.map(({ y }) => mark.y + y * ART);
  return [Math.min(...xs), Math.max(...xs) + ART, Math.min(...ys), Math.max(...ys) + ART];
};

describe('the camp’s stage', () => {
  it('pitches an orange tent, its project named in orange and its changes counted above it', () => {
    const stage = campStage(FIXTURES.guardian.figures);
    expect(textsOf(stage)).toEqual(['gitlab-rebased', '18 changes']);
    const [name] = marksOf(stage).filter((mark) => mark.kind === 'text');
    expect(name?.colour).toEqual(TANUKI_ORANGE);
    expect(tentsOf(18)).toHaveLength(1);
  });

  it('hangs a lit lantern beside the tent, its glow flickering gently with time', () => {
    const glowAt = (time: number) => marksOf(campOf(18), { time }).find((mark) => mark.kind === 'glow');
    expect(glowAt(0)?.x).toBeGreaterThan(0);
    expect(glowAt(0)?.colour).toEqual(LAMPLIGHT);
    expect(glowAt(1.3)?.alpha).not.toBe(glowAt(0)?.alpha);
  });

  it('climbs the road up to the tent door, lit as the room’s action plays', () => {
    const [lit] = climbOf(18);
    const rows = lit?.pixels.map(({ y }) => y) ?? [];
    expect(lit?.pixels.every(({ x }) => Math.abs(x) <= 1)).toBe(true);
    expect((lit?.y ?? 0) + Math.max(...rows) * ART).toBeGreaterThan(4.4);
    expect(climbOf(18, 0)[0]?.pixels).toEqual([]);
    expect(climbOf(18, 0.5)[0]?.pixels.length).toBeLessThan(lit?.pixels.length ?? 0);
  });

  it('draws every counted tree bright, in two tones with checker shading and a trunk', () => {
    const trees = treesOf(MOST_TREES);
    expect(trees.every((tree) => tree.alpha === 1)).toBe(true);
    expect(new Set(trees[0]?.pixels.map(({ colour }) => colour.join()))).toHaveProperty('size', 3);
  });

  it('clears the dark ground behind the camp above the road, leaving the road itself bare', () => {
    const [ground] = campOf(18).scenery?.({ arrive: 1, action: 1, time: 0, walker: 0 }) ?? [];
    expect(ground?.kind).toBe('pixels');
    if (ground?.kind !== 'pixels') return;
    expect(ground.colour).toEqual(BG);
    expect(ground.pixels.every(({ y }) => y < -2)).toBe(true);
  });

  it('plants one tree per change in the top project', () => {
    expect(treesOf(18)).toHaveLength(18);
    expect(treesOf(1)).toHaveLength(1);
    expect(campOf(18).key?.lines).toEqual(['One tree = one change']);
  });

  it('plants one tree per batch of changes once there are more than forty', () => {
    expect(treeUnit(40)).toBe(1);
    expect(treeUnit(41)).toBe(2);
    expect(treeUnit(114)).toBe(5);
    expect(treeUnit(590)).toBe(20);
    expect(treeUnit(1_000)).toBe(25);
    expect(treeUnit(1_001)).toBe(50);
    expect(treesFor(590)).toBe(30);
    expect(treesOf(590)).toHaveLength(30);
    expect(campOf(590).key?.lines).toEqual(['One tree = 20 changes']);
    expect(campOf(12_345).key?.lines).toEqual(['One tree = 500 changes']);
  });

  it('keeps every tree off the climb up to the tent', () => {
    for (const count of [7, 23, MOST_TREES]) {
      for (const { x, y } of pinesAround(count, 'gitlab')) {
        const besideClimb = x + 3 * ART > -ART && x - 2 * ART < 27 * ART && y > 1.6;
        const onUpOrDown = Math.abs(x) < 3 * ART || Math.abs(x - 26 * ART) < 3 * ART;
        expect(besideClimb && (onUpOrDown || y - 6 * ART < 1.6 + 2 * ART)).toBe(false);
      }
    }
  });

  it('places every tree, the same way each time, clear of the tent, its labels and the road', () => {
    for (const count of [1, 7, 23, 31, MOST_TREES]) {
      const trees = pinesAround(count, LONG_NAME.slice(0, 24));
      expect(trees).toHaveLength(count);
      expect(pinesAround(count, LONG_NAME.slice(0, 24))).toEqual(trees);
      for (const { x, y } of trees) {
        expect(y).toBeLessThanOrEqual(4.4);
        expect(Math.abs(x) > 6.9 || y < -2.25 || y - 6 * ART > 1.9).toBe(true);
      }
    }
  });

  it('never names a private project, calling it a private project', () => {
    expect(textsOf(campOf(9, null))).toEqual(['a private project', '9 changes']);
  });

  it('shortens a long project name to fit the room', () => {
    expect(textsOf(campOf(5, LONG_NAME))[0]).toBe('frontend-platform-desig…');
  });

  it('leaves an empty clearing when nothing was merged: no tent and no key', () => {
    const stage = campStage(EDGE_CASES.nothingMerged);
    expect(marksOf(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
  });

  it('reveals its trees as the room’s action plays and holds still with time', () => {
    expect(treesOf(18, 'gitlab', { action: 0 })).toEqual([]);
    const still = (time: number) => marksOf(campOf(18), { time }).filter((mark) => mark.kind !== 'glow');
    expect(still(4)).toEqual(still(0));
  });

  it('stays within the room', () => {
    for (const merged of [1, 18, 40, 590, 12_345]) {
      const stage = campOf(merged, LONG_NAME);
      expect(stage.side).toBe('right');
      for (const mark of marksOf(stage)) {
        const [left, right, top, bottom] = reach(mark);
        expect(left).toBeGreaterThanOrEqual(-11);
        expect(right).toBeLessThanOrEqual(11);
        expect(top).toBeGreaterThanOrEqual(-13);
        expect(bottom).toBeLessThanOrEqual(9);
      }
    }
  });
});
