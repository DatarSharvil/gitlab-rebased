import { describe, expect, it } from 'vitest';
import { marksOf, SETTLED_MOMENT, textsOf } from '../../testing/stage';
import { BG, TANUKI_ORANGE } from '../palette';
import { ART, type StageMark } from '../stage';
import type { ProjectMerges } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { MOST_STARS, rangeStage } from './rangeStage';

const rangeOf = (projectMerges: ProjectMerges[]) => rangeStage({ projectMerges });

const starsOf = (projectMerges: ProjectMerges[], time = 0) =>
  (rangeOf(projectMerges).marks?.({ ...SETTLED_MOMENT, time }) ?? []).flatMap((mark) =>
    mark.kind === 'pixels' ? [mark] : [],
  );

const armOf = (star: ReturnType<typeof starsOf>[number]) => Math.max(...star.pixels.map(({ x }) => x));

const reach = (mark: StageMark) => {
  if (mark.kind !== 'pixels') return [mark.x, mark.x, mark.y, mark.y];
  const xs = mark.pixels.map(({ x }) => mark.x + x * ART);
  const ys = mark.pixels.map(({ y }) => mark.y + y * ART);
  return [Math.min(...xs), Math.max(...xs) + ART, Math.min(...ys), Math.max(...ys) + ART];
};

describe('the range’s stage', () => {
  it('draws one star per project, the biggest orange and larger than the rest', () => {
    const stars = starsOf(FIXTURES.guardian.figures.projectMerges);
    expect(stars).toHaveLength(9);
    expect(stars[0]?.colour).toEqual(TANUKI_ORANGE);
    expect(stars.slice(1).every((star) => star.colour !== TANUKI_ORANGE)).toBe(true);
    const [biggest = 0, next = 0, ...rest] = stars.map(armOf);
    expect(biggest).toBeGreaterThan(Math.max(next, ...rest));
    expect(next).toBeGreaterThan(rest.at(-1) ?? next);
  });

  it('joins the stars with dotted lines and drops one from the biggest star to the road', () => {
    const dots = marksOf(rangeOf(FIXTURES.guardian.figures.projectMerges)).filter((mark) => mark.kind === 'square');
    expect(dots.length).toBeGreaterThan(20);
    const drop = dots.filter((dot) => dot.colour === TANUKI_ORANGE);
    expect(drop.every((dot) => dot.x === 0 && dot.y < 5)).toBe(true);
    expect(Math.max(...drop.map((dot) => dot.y))).toBeGreaterThan(4);
  });

  it('names the biggest with its changes and the next two dim', () => {
    const stage = rangeOf(FIXTURES.guardian.figures.projectMerges);
    expect(textsOf(stage)).toEqual(['gitlab-rebased', '18 changes', 'gitlab', 'gitlab-ui']);
    const [biggest, , next] = marksOf(stage).filter((mark) => mark.kind === 'text');
    expect(biggest?.colour).toEqual(TANUKI_ORANGE);
    expect(next?.alpha).toBeLessThan(1);
  });

  it('never names a private project, calling the biggest a private project', () => {
    expect(
      textsOf(
        rangeOf([
          { name: null, merged: 9 },
          { name: null, merged: 4 },
          { name: 'gitlab', merged: 2 },
        ]),
      ),
    ).toEqual(['a private project', '9 changes', 'gitlab']);
  });

  it('shows a single orange star for one project, with nothing to join', () => {
    const stage = rangeOf(FIXTURES.minimum.figures.projectMerges);
    expect(starsOf(FIXTURES.minimum.figures.projectMerges)).toHaveLength(1);
    expect(marksOf(stage).filter((mark) => mark.kind === 'square' && mark.colour !== TANUKI_ORANGE)).toEqual([]);
    expect(stage.key?.lines).toEqual(['One star = one project']);
  });

  it('gives the biggest star a pale core with a warm glint round it', () => {
    const [biggest] = starsOf(FIXTURES.guardian.figures.projectMerges);
    const at = (x: number, y: number) => biggest?.pixels.find((pixel) => pixel.x === x && pixel.y === y)?.colour;
    expect(at(0, 0)).toEqual([255, 240, 230]);
    expect(at(1, 0)).toEqual([255, 201, 166]);
    expect(at(3, 0)).toEqual(TANUKI_ORANGE);
  });

  it('sets the stars in a dark clearing with a dithered rim, behind them', () => {
    const [clearing, ...rest] = rangeOf(FIXTURES.guardian.figures.projectMerges).scenery?.(SETTLED_MOMENT) ?? [];
    expect(rest).toEqual([]);
    expect(clearing?.kind === 'pixels' && clearing.colour).toEqual(BG);
    const rows = clearing?.kind === 'pixels' ? clearing.pixels.filter(({ y }) => y === 0).map(({ x }) => x) : [];
    const edge = Math.max(...rows);
    expect(rows).not.toContain(edge - 1);
  });

  it('caps a very wide year at its biggest projects and says so in the key', () => {
    const { projectMerges } = FIXTURES.maximum.figures;
    expect(starsOf(projectMerges)).toHaveLength(MOST_STARS);
    expect(rangeOf(projectMerges).key?.lines).toEqual([
      'One star = one project',
      `Your ${MOST_STARS} biggest of ${projectMerges.length}`,
    ]);
  });

  it('leaves the sky empty when nothing was merged', () => {
    const stage = rangeStage(EDGE_CASES.nothingMerged);
    expect(marksOf(stage)).toEqual([]);
    expect(stage.key).toBeUndefined();
  });

  it('twinkles with time and holds still at time zero', () => {
    const { projectMerges } = FIXTURES.guardian.figures;
    expect(starsOf(projectMerges, 0)).toEqual(starsOf(projectMerges, 0));
    expect(starsOf(projectMerges, 1.3).map(({ alpha }) => alpha)).not.toEqual(
      starsOf(projectMerges, 0).map(({ alpha }) => alpha),
    );
  });

  it('stays within the room', () => {
    for (const { projectMerges } of [FIXTURES.minimum.figures, FIXTURES.guardian.figures, FIXTURES.maximum.figures]) {
      const stage = rangeOf(projectMerges);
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
