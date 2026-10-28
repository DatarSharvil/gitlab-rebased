import { mix, PURPLE, type Rgb, WHITE } from '../palette';
import { type FrameStage, type GridPoint, HALF_CELL, type StageCells, type StageMark, smoother } from '../stage';
import { hash2 } from '../stageLayouts';
import { stagger } from '../stageTween';
import { counted } from './frameCopy';

const MOST_MARKS = 400;
const WIDEST = 25;
const RING = 14.5;
const DIM = 0.2;
const DIM_SWATCH: Rgb = [110, 108, 122];
const KEY_GAP = 1.9;
const CENTRE: GridPoint = { x: 0, y: 0 };
const ROCK: Rgb = mix(PURPLE, [60, 56, 80], 0.7);
const STALACTITE = { every: 2.1, above: 2.4, reach: 3, least: 0.7, most: 1.5 } as const;

export const stalactitesOf = (grid: readonly GridPoint[]): (GridPoint & { size: number })[] => {
  if (!grid.length) return [];
  const left = Math.min(...grid.map(({ x }) => x)) - STALACTITE.reach;
  const right = Math.max(...grid.map(({ x }) => x)) + STALACTITE.reach;
  const top = Math.min(...grid.map(({ y }) => y)) - STALACTITE.above;
  const count = Math.max(2, Math.floor((right - left) / STALACTITE.every));
  return Array.from({ length: count + 1 }, (_, index) => {
    const size = STALACTITE.least + (STALACTITE.most - STALACTITE.least) * hash2(index, 7);
    return { x: left + ((right - left) * index) / count, y: top - size * 0.8, size };
  });
};

const reviewGrid = (count: number): GridPoint[] => {
  const columns = Math.min(WIDEST, Math.max(1, Math.round(Math.sqrt(count) * 1.25)));
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => ({
    x: (index % columns) - (columns - 1) / 2,
    y: Math.floor(index / columns) - (rows - 1) / 2,
  }));
};

const describeGrid = (marks: number, perMark: number): string =>
  marks === 0
    ? 'No reviews this year, so the stage holds only the lead block'
    : `A cave of ${counted(marks, 'dim crystal')}, ${perMark === 1 ? 'one for each review' : `each for ${counted(perMark, 'review')}`} you gave`;

export const liftedStage = (cells: StageCells, reviews: number, moved: number | null): FrameStage => {
  const perMark = Math.max(1, Math.ceil(reviews / MOST_MARKS));
  const grid = reviewGrid(Math.ceil(Math.max(0, reviews) / perMark));
  const bottom = grid.at(-1)?.y ?? 0;
  const stalactites = stalactitesOf(grid);
  const lit = Math.ceil((moved ?? 0) / perMark);
  const isLit = (index: number) =>
    Math.floor(((index + 1) * lit) / grid.length) > Math.floor((index * lit) / grid.length);
  return {
    label: `${describeGrid(grid.length, perMark)}${lit ? `, ${lit} of them lit for moving someone forward` : ''}`,
    side: 'right',
    backdrop: 'void',
    sprite: 'crystal',
    cells,
    place: (_action, out) => {
      out.length = cells.count;
      for (let index = 0; index < cells.count; index++) {
        const angle = (index / cells.count) * 2 * Math.PI;
        out[index] = { x: Math.cos(angle) * RING, y: Math.sin(angle) * RING, scale: 1, alpha: 0, colour: [...WHITE] };
      }
    },
    lead: grid[0] ?? CENTRE,
    key: grid.length
      ? {
          x: (grid[0]?.x ?? 0) - HALF_CELL,
          y: bottom + KEY_GAP,
          lines: [
            {
              text: perMark === 1 ? 'each crystal is one review' : `each crystal is ${counted(perMark, 'review')}`,
              swatch: { colour: DIM_SWATCH, shape: 'crystal' },
            },
            ...(lit
              ? [{ text: 'lit: it moved someone forward', swatch: { colour: WHITE, shape: 'crystal' as const } }]
              : []),
          ],
        }
      : undefined,
    scenery: ({ arrive }): StageMark[] => {
      const alpha = 0.7 * smoother(arrive / 0.6);
      return stalactites.map(({ x, y, size }) => ({
        kind: 'sprite',
        sprite: 'stalactite',
        x,
        y,
        size,
        colour: ROCK,
        alpha,
      }));
    },
    marks: ({ arrive }): StageMark[] =>
      grid.map(({ x, y }, index) => ({
        kind: 'square',
        x,
        y,
        size: 1,
        colour: WHITE,
        alpha: (isLit(index) ? 1 : DIM) * smoother((arrive - stagger(index)) / 0.7),
      })),
  };
};
