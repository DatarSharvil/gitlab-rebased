import { describe, expect, it } from 'vitest';
import { marksOf, textsOf } from '../../testing/stage';
import { BG, INK, TANUKI_ORANGE } from '../palette';
import { ART, type StageMark } from '../stage';
import { buildWithGitLabStage } from './buildWithGitLabStage';

type Pixels = Extract<StageMark, { kind: 'pixels' }>;

const pixelsOf = (marks: readonly StageMark[]) =>
  marks.flatMap((mark) => (mark.kind === 'pixels' ? mark.pixels.map((pixel) => ({ ...pixel, mark })) : []));

const tree = (moment = {}) => {
  const stage = buildWithGitLabStage();
  return stage.marks?.({ arrive: 1, action: 1, time: 0, walker: 0, ...moment }) ?? [];
};

const leafMarks = (moment = {}) => tree(moment).filter((mark): mark is Pixels => mark.kind === 'pixels');

const leavesOf = (marks: readonly Pixels[]) => {
  const solid = marks.flatMap(({ pixels }) => pixels.filter(({ alpha }) => (alpha ?? 1) >= 0.99));
  return {
    root: solid.filter(({ colour }) => colour === INK),
    you: solid.filter(({ colour }) => colour === TANUKI_ORANGE),
  };
};

describe('the build-with-GitLab stage', () => {
  it('hangs a banner from a crossbar on two posts standing on the road', () => {
    const board = buildWithGitLabStage().scenery?.({ arrive: 1, action: 1, time: 0, walker: 0 }) ?? [];
    const pixels = pixelsOf(board);
    expect(Math.max(...pixels.map(({ y }) => y))).toBe(-1);
    const feet = new Set(pixels.filter(({ y }) => y === -1).map(({ x }) => x));
    expect([...feet].sort((a, b) => a - b)).toEqual([-21, -20, -19, 18, 19, 20]);
  });

  it('notches the banner’s bottom edge with alternating tabs', () => {
    const board = buildWithGitLabStage().scenery?.({ arrive: 1, action: 1, time: 0, walker: 0 }) ?? [];
    const bottoms = [-18, -12].map((left) =>
      Math.max(
        ...pixelsOf(board)
          .filter(({ x, colour }) => x === left + 2 && colour !== BG)
          .map(({ y }) => y),
      ),
    );
    expect(bottoms[0]).toBeGreaterThan(bottoms[1] ?? 0);
  });

  it('sways the banner’s hem with time and holds it still at time 0', () => {
    const hemAt = (time: number) =>
      pixelsOf(buildWithGitLabStage().scenery?.({ arrive: 1, action: 1, time, walker: 0 }) ?? [])
        .filter(({ x, colour }) => x === -16 && colour !== BG)
        .reduce((lowest, { y }) => Math.max(lowest, y), Number.NEGATIVE_INFINITY);
    expect(hemAt(0)).toBe(hemAt(0));
    expect(hemAt(1)).toBeLessThan(hemAt(0));
  });

  it('clears a dark patch behind the board that stops short of the road', () => {
    const board = buildWithGitLabStage().scenery?.({ arrive: 1, action: 1, time: 0, walker: 0 }) ?? [];
    const behind = pixelsOf(board).filter(({ colour }) => colour === BG);
    expect(behind.length).toBeGreaterThan(0);
    expect(Math.max(...behind.map(({ y }) => y))).toBeLessThan(-1);
  });

  it('glows behind your leaf once it grows', () => {
    expect(
      tree()
        .filter(({ kind }) => kind === 'glow')
        .map(({ colour }) => colour),
    ).toEqual([TANUKI_ORANGE]);
    expect(tree({ action: 0 }).filter(({ kind }) => kind === 'glow')).toEqual([]);
  });

  it('grows a commit tree from one white root to a row of leaves, one orange leaf that is you', () => {
    const { root, you } = leavesOf(leafMarks());
    expect(root).toHaveLength(4);
    expect(you).toHaveLength(4);
    expect(Math.min(...root.map(({ y }) => y))).toBeLessThan(Math.min(...you.map(({ y }) => y)));
  });

  it('grows nothing before the room acts', () => {
    expect(leafMarks({ action: 0 }).flatMap(({ pixels }) => pixels)).toEqual([]);
  });

  it('pulses your leaf gently with time and holds still at time 0', () => {
    const halo = (time: number) =>
      leafMarks({ time })
        .flatMap(({ pixels }) => pixels)
        .find(({ colour, alpha }) => colour === TANUKI_ORANGE && (alpha ?? 1) < 1)?.alpha;
    expect(halo(0)).toBe(halo(0));
    expect(halo(2)).not.toBe(halo(0));
  });

  it('keys the dots the same for every reader, with no other words', () => {
    const stage = buildWithGitLabStage();
    expect(stage.key).toEqual({ y: 8, lines: ['One dot = one builder. The orange one is you.'] });
    expect(textsOf(stage)).toEqual([]);
    expect(stage.side).toBe('right');
  });

  it('stays within its room', () => {
    for (const { x, y, mark } of pixelsOf(marksOf(buildWithGitLabStage()))) {
      expect(Math.abs(mark.x + x * ART)).toBeLessThanOrEqual(11);
      expect(mark.y + y * ART).toBeGreaterThanOrEqual(-13);
      expect(mark.y + y * ART).toBeLessThanOrEqual(9);
    }
  });
});
