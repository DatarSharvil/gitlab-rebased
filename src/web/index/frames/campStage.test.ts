import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import { TANUKI_ORANGE } from '../palette';
import { ART, type StageMark } from '../stage';
import { campStage, MOST_TREES, pinesAround, treesFor, treeUnit } from './campStage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';

const LONG_NAME = 'frontend-platform-design-system-component-library-migration-tooling';

const campOf = (merged: number, name: string | null = 'gitlab') =>
  campStage({ projectMerges: [{ name, merged }], totalMergedMRs: merged });

const pixelsOf = (merged: number, name: string | null = 'gitlab') =>
  marksOf(campOf(merged, name)).flatMap((mark) => (mark.kind === 'pixels' ? [mark] : []));

const treesOf = (merged: number, name: string | null = 'gitlab') =>
  pixelsOf(merged, name).filter((mark) => mark.colour !== TANUKI_ORANGE);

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
    expect(pixelsOf(18).filter((mark) => mark.colour === TANUKI_ORANGE)).toHaveLength(1);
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

  it('draws trees near the tent brighter than those further out', () => {
    const trees = treesOf(MOST_TREES);
    expect(trees[0]?.alpha).toBeGreaterThan(trees.at(-1)?.alpha ?? 1);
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
    expect(marksOf(campOf(18), { action: 0 }).filter((mark) => mark.kind === 'pixels')).toHaveLength(1);
    expect(marksOf(campOf(18), { time: 4 })).toEqual(marksOf(campOf(18)));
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
