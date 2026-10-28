import { COOL, mix, ORANGE, PINK, PURPLE, type Rgb, SOFT_INK } from '../palette';
import {
  type CellTarget,
  cellKey,
  type FrameStage,
  HALF_CELL,
  type StageCells,
  type StageMark,
  type StageMoment,
  smoother,
} from '../stage';
import { hash2, placeAll, radialSort } from '../stageLayouts';
import type { ProjectMerges } from '../storyFigures';
import { counted } from './frameCopy';
import { formatFigure } from './frameFigure';

const REACH_BOUNDS = { left: -12, right: 12, top: -12.5, bottom: 9.4 } as const;

const GAP = 1;
const ROW_GAPS = [2.4, 2, 1.6, 1.2];
const WIDENINGS = [1.25, 2, 3, 5];
const MOST_COLUMNS = 2 * (REACH_BOUNDS.right - REACH_BOUNDS.left);
const LABEL_ROOM = 1.2;
const LABEL_DROP = 1.05;
const KEY_DROP = 2.6;
const KEY_DEPTH = 3;
const WAVE = { every: 2.6, jitter: 1.2, shore: 1.1, below: 2.2, bob: 0.18, size: 1.1, alpha: 0.55 } as const;
const WATER: Rgb = mix(PURPLE, COOL, 0.45);

interface Shore {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const wavesOf = (shores: readonly Shore[]): { x: number; y: number }[] => {
  const waves: { x: number; y: number }[] = [];
  const { left, right, top, bottom } = REACH_BOUNDS;
  for (let row = 0; top + row * WAVE.every <= bottom; row++) {
    for (let column = 0; left + column * WAVE.every <= right; column++) {
      const x = left + column * WAVE.every + (hash2(column, row) - 0.5) * WAVE.jitter;
      const y = top + row * WAVE.every + (hash2(row + 31, column) - 0.5) * WAVE.jitter;
      const onLand = shores.some(
        (shore) =>
          x > shore.left - WAVE.shore &&
          x < shore.right + WAVE.shore &&
          y > shore.top - WAVE.shore &&
          y < shore.bottom + WAVE.below,
      );
      if (!onLand) waves.push({ x, y });
    }
  }
  return waves;
};

const grad3 = (t: number): [number, number, number] =>
  t < 0.5 ? mix(ORANGE, PINK, t / 0.5) : mix(PINK, PURPLE, (t - 0.5) / 0.5);

interface Shape {
  cells: number;
  w: number;
  h: number;
}

interface Packed extends Shape {
  x: number;
  y: number;
}

interface Packing {
  islands: Packed[];
  width: number;
  height: number;
}

const islandCells = (projects: readonly ProjectMerges[], { count, perCell }: StageCells): number[] => {
  const total = Math.max(count, projects.length);
  const quotas = projects.map(({ merged }) => merged / perCell);
  const sizes = quotas.map((quota) => Math.max(1, Math.floor(quota)));
  const pick = (better: (gap: number, best: number) => boolean, allowed: (size: number) => boolean) => {
    let chosen = -1;
    sizes.forEach((size, index) => {
      if (!allowed(size)) return;
      const gap = (quotas[index] ?? 0) - size;
      if (chosen < 0 || better(gap, (quotas[chosen] ?? 0) - (sizes[chosen] ?? 0))) chosen = index;
    });
    return chosen;
  };
  let left = total - sizes.reduce((sum, size) => sum + size, 0);
  for (; left > 0; left--) {
    const index = pick(
      (gap, best) => gap > best,
      () => true,
    );
    sizes[index] = (sizes[index] ?? 0) + 1;
  }
  for (; left < 0; left++) {
    const index = pick(
      (gap, best) => gap < best,
      (size) => size > 1,
    );
    if (index < 0) break;
    sizes[index] = (sizes[index] ?? 0) - 1;
  }
  return sizes;
};

const shapeOf = (cells: number, widening: number): Shape => {
  const w = Math.min(MOST_COLUMNS, cells <= 3 ? cells : Math.ceil(Math.sqrt(cells * widening)));
  return { cells, w, h: Math.ceil(cells / w) };
};

const pack = (shapes: readonly Shape[], columns: number, rowGap: number): Packing | undefined => {
  const sky = new Array<number>(columns + GAP).fill(0);
  const islands: Packed[] = [];
  for (const shape of shapes) {
    if (shape.w > columns) return undefined;
    let spot: { x: number; y: number } | undefined;
    for (let x = 0; x + shape.w <= columns; x++) {
      const y = Math.max(...sky.slice(x, x + shape.w + GAP));
      if (!spot || y < spot.y) spot = { x, y };
    }
    if (!spot) return undefined;
    sky.fill(spot.y + shape.h + rowGap, spot.x, spot.x + shape.w + GAP);
    islands.push({ ...shape, ...spot });
  }
  return {
    islands,
    width: Math.max(...islands.map(({ x, w }) => x + w)),
    height: Math.max(...islands.map(({ y, h }) => y + h)),
  };
};

const fitScale = ({ width, height }: Packing): number =>
  Math.min(
    1,
    (REACH_BOUNDS.right - REACH_BOUNDS.left) / Math.max(1, width - 1),
    (REACH_BOUNDS.bottom - REACH_BOUNDS.top) / Math.max(1, height - 1),
  );

const spread = ({ width, height }: Packing) => Math.max(width, height);

interface Fitted extends Packing {
  scale: number;
  labelRoom: number;
}

const roomier = (a: Fitted, b: Fitted | undefined) =>
  !b || a.scale > b.scale || (a.scale === b.scale && spread(a) < spread(b));

const packIslands = (sizes: readonly number[]): Fitted => {
  let best: Fitted | undefined;
  let cramped: Fitted | undefined;
  for (const widening of WIDENINGS) {
    const shapes = sizes.map((cells) => shapeOf(cells, widening));
    const widest = Math.max(...shapes.map(({ w }) => w));
    for (const rowGap of ROW_GAPS) {
      let chosen: Fitted | undefined;
      for (let columns = widest; columns <= MOST_COLUMNS; columns++) {
        const packing = pack(shapes, columns, rowGap);
        if (!packing) continue;
        const scale = fitScale(packing);
        const fitted = { ...packing, scale, labelRoom: rowGap * scale };
        if (fitted.labelRoom >= LABEL_ROOM) {
          if (roomier(fitted, chosen)) chosen = fitted;
        } else if (!cramped || fitted.labelRoom > cramped.labelRoom) cramped = fitted;
      }
      if (chosen?.scale === 1) return chosen;
      if (chosen && roomier(chosen, best)) best = chosen;
    }
  }
  return best ?? cramped ?? { islands: [], width: 0, height: 0, scale: 1, labelRoom: 0 };
};

const describe = (projects: number, cells: StageCells): string =>
  `${counted(projects, 'island')} in a lake, ${projects === 1 ? 'the project' : 'one for each project'} you merged into, sized by its merge requests, ${cellKey(cells, 'tile of land')}`;

export const reachStage = (cells: StageCells, projects: readonly ProjectMerges[]): FrameStage => {
  if (projects.length === 0) {
    return {
      label: 'No merge requests merged this year, so the stage holds only the lead block',
      side: 'left',
      backdrop: 'stars',
      cells,
      place: placeAll([]),
      lead: 0,
    };
  }
  const { islands, width, height, scale } = packIslands(islandCells(projects, cells));
  const middle = (REACH_BOUNDS.top + REACH_BOUNDS.bottom) / 2;
  const at = (column: number, row: number) => ({
    x: (column - (width - 1) / 2) * scale,
    y: middle + (row - (height - 1) / 2) * scale,
  });
  const last = Math.max(1, islands.length - 1);
  const placed = islands.map((island, index) => {
    const colour = grad3(index / last);
    const corner = at(island.x, island.y + island.h - 1);
    return {
      x: corner.x,
      bottom: corner.y,
      cells: Array.from(
        { length: island.cells },
        (_, k): CellTarget => ({
          ...at(island.x + (k % island.w), island.y + Math.floor(k / island.w)),
          scale,
          alpha: 1,
          colour: [...colour],
        }),
      ),
    };
  });
  const [largest] = placed;
  const heartX = largest ? largest.cells.reduce((sum, cell) => sum + cell.x, 0) / largest.cells.length : 0;
  const heartY = largest ? largest.cells.reduce((sum, cell) => sum + cell.y, 0) / largest.cells.length : 0;
  const heart = largest?.cells.reduce((best, cell) =>
    Math.hypot(cell.x - heartX, cell.y - heartY) < Math.hypot(best.x - heartX, best.y - heartY) ? cell : best,
  );
  const targets = radialSort(placed.flatMap((island) => island.cells));
  const labels = placed.map((island, index) => ({
    x: island.x,
    y: island.bottom + scale * HALF_CELL + LABEL_DROP - HALF_CELL,
    text: formatFigure(projects[index]?.merged ?? 0),
  }));
  const lowest = Math.max(...placed.map(({ bottom }) => bottom));
  const keyX = Math.min(...placed.map(({ x }) => x)) - scale * HALF_CELL;
  const waves = wavesOf([
    {
      left: REACH_BOUNDS.left - WAVE.every,
      right: REACH_BOUNDS.right + WAVE.every,
      top: lowest + KEY_DROP - 1,
      bottom: lowest + KEY_DROP + KEY_DEPTH,
    },
    ...placed.map(({ cells: land }) => ({
      left: Math.min(...land.map(({ x }) => x)) - scale * HALF_CELL,
      right: Math.max(...land.map(({ x }) => x)) + scale * HALF_CELL,
      top: Math.min(...land.map(({ y }) => y)) - scale * HALF_CELL,
      bottom: Math.max(...land.map(({ y }) => y)) + scale * HALF_CELL,
    })),
  ]);

  return {
    label: describe(projects.length, cells),
    side: 'left',
    backdrop: 'stars',
    sprite: 'land',
    cells,
    place: placeAll(targets),
    lead: heart ? targets.indexOf(heart) : 0,
    key: {
      x: keyX,
      y: lowest + KEY_DROP,
      lines: [
        {
          text:
            projects.length === 1
              ? 'the island is your one project'
              : `each island is one of your ${formatFigure(projects.length)} projects`,
        },
        { text: cellKey(cells, 'tile of land') },
        { text: 'the number is its merge requests' },
      ],
    },
    scenery: ({ arrive, time }: StageMoment): StageMark[] => {
      const alpha = WAVE.alpha * smoother((arrive - 0.4) / 0.6);
      return waves.map(({ x, y }, index) => ({
        kind: 'sprite',
        sprite: 'wave',
        x: x + WAVE.bob * Math.sin(0.8 * time + index),
        y,
        size: WAVE.size,
        colour: WATER,
        alpha,
      }));
    },
    marks: ({ arrive }): StageMark[] => {
      const alpha = 0.9 * smoother((arrive - 0.5) / 0.5);
      return labels.map((label) => ({
        kind: 'text',
        ...label,
        x: label.x - scale * HALF_CELL,
        colour: SOFT_INK,
        alpha,
        size: 'caption',
        weight: 500,
      }));
    },
  };
};
