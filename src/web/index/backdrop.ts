import { threshold } from './dither';
import { BG, mix, type Rgb, TANUKI_PURPLE } from './palette';
import { artScaleAtMost, checked, type FrameStage, layoutOf, smooth } from './stage';
import { hash2 } from './stageLayouts';
import { HORIZON, type World, type WorldRoom, worldOf } from './world';

export type Ground = 'meadow' | 'forest' | 'rock' | 'under' | 'field' | 'village';

export interface Clearing {
  up: number;
  down: number;
}

export interface Tuft {
  x: number;
  y: number;
  shape: number;
  ink: number;
}

export interface Backdrop {
  cell: number;
  columns: number;
  rows: number;
  horizon: number;
  cells: Uint8Array;
  tufts: readonly Tuft[];
}

type Rect = readonly [x: number, y: number, width: number, height: number];

const HASH_UNIT = 4;

const hashMark = ([dx, dy, size, slant = 0]: readonly number[]): Rect[] => {
  const [x, y, s] = [(dx ?? 0) * HASH_UNIT, (dy ?? 0) * HASH_UNIT, (size ?? 0) * HASH_UNIT];
  const skew = slant * s * 0.28;
  return [0.33, 0.68].flatMap((at): Rect[] => {
    const runs: [number, number, number, number][] = [];
    for (let step = 0; step < Math.round(s); step++) {
      const column = Math.round(x + at * s + skew * (1 - step / s));
      const last = runs.at(-1);
      if (last && last[0] === column) last[3] += 1;
      else runs.push([column, Math.round(y) + step, 1, 1]);
    }
    const [from, to] = [x + 0.06 * s + skew * (1 - at), x + 0.94 * s + skew * (1 - at)].map(Math.round);
    return [...runs, [from ?? 0, Math.round(y + at * s), (to ?? 0) - (from ?? 0), 1]];
  });
};

export const TUFT_SHAPES: readonly (readonly Rect[])[] = [
  [[0, 0, 5]],
  [
    [0, 0, 5],
    [6, 2, 5],
  ],
  [
    [2.5, 0, 5],
    [0, 4.5, 5],
    [5, 4.5, 5],
  ],
  [
    [2.5, 0, 5, 1],
    [0, 4.5, 5, 1],
    [5, 4.5, 5, 1],
  ],
  [
    [5, 0, 5],
    [0, 4.5, 5],
    [5, 4.5, 5],
    [10, 4.5, 5],
  ],
  [
    [1.8, 0, 3.6],
    [0, 3.2, 3.6],
    [3.6, 3.2, 3.6],
  ],
].map((marks) => marks.flatMap(hashMark));

export const TUFT_INKS: readonly Rgb[] = [
  [61, 57, 83],
  [52, 48, 74],
];

const TUFTS = { down: 16, across: 24, from: 6, margin: 2, keys: 22, odds: { meadow: 0.42, forest: 0.26 } } as const;

const SHAPE_ODDS = [0.22, 0.42, 0.72, 0.86, 0.92] as const;

const pickShape = (roll: number): number => {
  const shape = SHAPE_ODDS.findIndex((under) => roll < under);
  return shape < 0 ? SHAPE_ODDS.length : shape;
};

const tuftBounds = (shape: number) => {
  const rects = TUFT_SHAPES[shape] ?? [];
  return {
    left: Math.min(...rects.map(([x]) => x)),
    top: Math.min(...rects.map(([, y]) => y)),
    right: Math.max(...rects.map(([x, , width]) => x + width)),
    bottom: Math.max(...rects.map(([, y, , height]) => y + height)),
  };
};

const FLOOR = 1;
const LOAM = 2;
const SHADE = 3;
const MOSS = 4;
const GRASS = 5;
const SEAM = 6;
const STONE = 7;
const RIDGE = 8;
const WALL = 9;
const BLADE = 10;
const PETAL = 11;
const BLOSSOM = 12;
const LAVENDER = 13;
const WOOD = 14;

const lifted = (by: Rgb): Rgb => [BG[0] + by[0], BG[1] + by[1], BG[2] + by[2]];
const toward = (ink: Rgb, share: number): Rgb => {
  const [r, g, b] = mix(BG, ink, share);
  return [Math.round(r), Math.round(g), Math.round(b)];
};
const DEEP: Rgb = [63, 47, 122];

export const LAND: Rgb = lifted([4, 4, 7]);

export const BACKDROP_INKS: readonly (Rgb | undefined)[] = [
  undefined,
  LAND,
  lifted([13, 11, 19]),
  lifted([18, 16, 22]),
  toward(DEEP, 0.3),
  toward(DEEP, 0.45),
  lifted([13, 7, 35]),
  [52, 48, 74],
  [71, 66, 94],
  [94, 88, 120],
  toward(TANUKI_PURPLE, 0.55),
  [215, 163, 201],
  [240, 230, 216],
  [165, 138, 230],
  [90, 75, 92],
];

const DARKER: Record<number, number> = {
  [STONE]: SHADE,
  [RIDGE]: SHADE,
  [WALL]: LOAM,
  [BLADE]: GRASS,
  [PETAL]: GRASS,
  [BLOSSOM]: GRASS,
  [LAVENDER]: GRASS,
  [WOOD]: LOAM,
};

export const DARKEST_INKS: ReadonlySet<number> = new Set([FLOOR, LOAM, SHADE, MOSS, GRASS, SEAM]);

const TAIL = 24;
const FRAY = 14;
const BLEND = 22;
const CHANNEL = { wide: 5, narrow: 2 };
const DISSOLVE = 15;
const RIM = 2;
const COPY_BELOW = 30;
const COPY_ABOVE = 100;

const noise = (x: number, y: number, seed: number): number => {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(x - x0), smooth(y - y0)];
  const at = (dx: number, dy: number) => hash2(x0 + dx + seed * 7919, y0 + dy - seed * 104729);
  const [a, b, c, d] = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

const groundsOf = (stages: readonly (FrameStage | undefined)[], world: World) => {
  const placed = world.rooms.flatMap((room, index) =>
    room ? [{ room, ground: stages[index]?.ground ?? 'meadow', clearing: stages[index]?.clearing }] : [],
  );
  const bounds = placed.slice(1).map(({ room }, index) => ((placed[index]?.room.row ?? 0) + room.row) / 2);
  const rows = new Map<number, { own: Ground; other: Ground; blend: number }>();
  const rowOf = (y: number) => {
    let row = rows.get(y);
    if (!row) {
      const band = bounds.findIndex((bound) => y < bound);
      const own = band < 0 ? placed.length - 1 : band;
      const up = y - (bounds[own - 1] ?? Number.NEGATIVE_INFINITY);
      const down = (bounds[own] ?? Number.POSITIVE_INFINITY) - y;
      const [off, other] = up < down ? [up, own - 1] : [down, own + 1];
      const ground = (index: number) => placed[index]?.ground ?? 'meadow';
      row = { own: ground(own), other: ground(other), blend: 0.5 * smooth(1 - off / BLEND) };
      rows.set(y, row);
    }
    return row;
  };
  return {
    placed,
    at: (x: number, y: number): Ground => {
      const { own, other, blend } = rowOf(y);
      return blend > 0 && noise(x / 10, y / 8, 5) < blend ? other : own;
    },
  };
};

const textured = (ground: Ground, x: number, y: number): number => {
  const p = noise(x / 11, y / 9, 6);
  const even = checked(x, y);
  if (ground === 'meadow') return p > 0.62 && even ? STONE : p < 0.22 && even ? SHADE : FLOOR;
  if (ground === 'forest') return p > 0.6 && even && x % 2 === 0 ? SHADE : FLOOR;
  if (ground === 'rock') {
    const brick = y % 4 === 1 && (x + (y >> 2) * 3) % 6 < 4 && noise(x / 12, y / 10, 3) > 0.35;
    return brick ? (noise(x / 9, y / 7, 7) > 0.45 ? RIDGE : STONE) : LOAM;
  }
  if (ground === 'under') {
    const q = noise(x / 9, y / 7, 77);
    if (p > 0.58 && even) return STONE;
    if (q > 0.6 && even) return SHADE;
    return y % 4 === 1 && (x + (y >> 2) * 3) % 7 < 4 && q > 0.4 ? SHADE : SEAM;
  }
  if (ground === 'field') return noise(x / 9, y / 7, 15) > 0.58 && even ? GRASS : MOSS;
  return (x + (y >> 2) * 3) % 6 === 0 || y % 4 === 0 ? SHADE : LOAM;
};

type Shape = readonly (readonly [number, number])[];

const shape = (...lines: string[]): Shape =>
  lines.flatMap((line, y) => [...line].flatMap((mark, x) => (mark === 'x' ? [[x, y] as const] : [])));

const TUFT = shape('..x..', 'x.x.x', 'x.x.x');
const PEBBLE = shape('.x.', 'xxx', 'xxx');
const PINE = shape('..x..', '.xxx.', 'xxxxx', '..x..');
const POST = shape('xxx', 'x..', 'x..');
const BLOOM = shape('x');
const STEM = shape('.', 'x');

const stampOf = (ground: Ground, roll: number, pick: number): { cells: Shape; ink: number }[] => {
  if (ground === 'rock' && roll < 0.06) return [{ cells: PEBBLE, ink: WALL }];
  if (ground === 'forest' && roll < 0.14) return [{ cells: PINE, ink: pick < 0.5 ? RIDGE : STONE }];
  if (ground === 'meadow' && roll < 0.08) return [{ cells: TUFT, ink: STONE }];
  if (ground === 'village' && roll < 0.05) return [{ cells: POST, ink: WOOD }];
  if (ground !== 'field') return [];
  if (roll < 0.17)
    return [
      { cells: BLOOM, ink: [PETAL, BLOSSOM, LAVENDER][Math.floor(pick * 3)] ?? PETAL },
      { cells: STEM, ink: BLADE },
    ];
  return roll < 0.31 ? [{ cells: TUFT, ink: BLADE }] : [];
};

const inCopy = (world: World, rooms: readonly WorldRoom[], x: number, y: number): boolean => {
  if (world.mobile) return true;
  const last = rooms.at(-1);
  if (last && y >= last.row + COPY_BELOW) return true;
  if (!last) return true;
  const besideCopy = ({ side }: WorldRoom) => (side === 'right' ? x < world.columns / 2 : x >= world.columns / 2);
  return rooms.some(
    (room, at) => (at === 0 || y >= room.row - COPY_ABOVE) && y < room.row + COPY_BELOW && besideCopy(room),
  );
};

export const backdropOf = (stages: readonly (FrameStage | undefined)[], width: number): Backdrop | undefined => {
  const world = worldOf(stages, width);
  if (!world.road) return undefined;
  const { columns, roadX, road } = world;
  const horizon = HORIZON;
  const rows = road.end + TAIL;
  const cells = new Uint8Array(columns * rows);
  const grounds = groundsOf(stages, world);
  const at = (x: number, y: number) => y * columns + x;
  const inside = (x: number, y: number) => x >= 0 && x < columns && y >= 0 && y < rows;

  for (let x = 0; x < columns; x++) {
    const top = Math.round(horizon + 2 * (noise(x / 14, 2, 9) * 2 - 1));
    for (let y = Math.max(0, top); y < rows; y++) {
      if (y < top + 2 && !checked(x, y)) continue;
      if ((rows - y) / FRAY < threshold(x, y) * 0.85 + hash2(x, y) * 0.15) continue;
      cells[at(x, y)] = textured(grounds.at(x, y), x, y);
    }
  }

  for (let gy = horizon + 1; gy < rows; gy += 5) {
    for (let gx = 0; gx < columns; gx += 7) {
      const x = gx + Math.floor(hash2(gx, gy + 9) * 4);
      const y = gy + Math.floor(hash2(gx + 8, gy) * 2);
      for (const { cells: marks, ink } of stampOf(grounds.at(x, y), hash2(gx + 4, gy + 4), hash2(gx + 41, gy))) {
        if (marks.every(([dx, dy]) => inside(x + dx, y + dy) && cells[at(x + dx, y + dy)])) {
          for (const [dx, dy] of marks) cells[at(x + dx, y + dy)] = ink;
        }
      }
    }
  }

  const reach = CHANNEL[layoutOf(world.mobile)];
  const cut = new Uint8Array(columns * rows);
  for (let y = road.start - reach; y <= road.end; y++) {
    const fade = Math.min(1, (road.end - y) / DISSOLVE + 0.15);
    const centre = roadX(y);
    for (let x = Math.max(0, centre - reach - 2); x <= Math.min(columns - 1, centre + reach + 2); x++) {
      const off = Math.abs(x - centre);
      if (!inside(x, y) || (off > reach && (off > reach + 1 || !checked(x, y)))) continue;
      if (fade < threshold(x, y) * 0.85 + hash2(x, y) * 0.15) continue;
      cells[at(x, y)] = 0;
      cut[at(x, y)] = 1;
    }
  }
  for (let y = road.start - reach - 1; y <= road.end + 1; y++) {
    const centre = roadX(y);
    for (let x = centre - reach - 4; x <= centre + reach + 4; x++) {
      if (!inside(x, y) || !cells[at(x, y)]) continue;
      const beside = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx = 0, dy = 0]) => inside(x + dx, y + dy) && cut[at(x + dx, y + dy)]);
      if (beside) cells[at(x, y)] = WALL;
    }
  }

  const artCells = artScaleAtMost(width) / world.cell;
  for (const { room, clearing } of grounds.placed) {
    if (!clearing) continue;
    const [top, bottom] = [room.row - clearing.up * artCells, room.row + clearing.down * artCells];
    for (let y = Math.floor(top) - RIM; y <= Math.ceil(bottom) + RIM; y++) {
      const out = Math.max(top - y, y - bottom, 0);
      const road = roadX(y);
      const [from, to] = room.side === 'right' ? [road, columns - 1] : [0, road];
      for (let x = from; x <= to; x++) {
        if (inside(x, y) && (out <= 0 || threshold(x, y) >= out / (RIM + 1))) cells[at(x, y)] = 0;
      }
    }
  }

  const rooms = grounds.placed.map(({ room }) => room);
  for (let y = horizon - 2; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      if (!inside(x, y)) continue;
      const ink = cells[at(x, y)] ?? 0;
      const darker = DARKER[ink];
      if (darker !== undefined && inCopy(world, rooms, x, y)) cells[at(x, y)] = darker;
    }
  }

  const tufts: Tuft[] = [];
  for (let gy = horizon + TUFTS.from; gy < rows; gy += TUFTS.down) {
    for (let gx = 0; gx < columns; gx += TUFTS.across) {
      const x = gx + Math.floor(hash2(gx + 3, gy + 17) * 10);
      const y = gy + Math.floor(hash2(gx + 23, gy + 5) * 6);
      const ground = grounds.at(x, y);
      const odds = ground === 'meadow' || ground === 'forest' ? TUFTS.odds[ground] : 0;
      if (hash2(gx * 7 + 1, gy * 5 + 2) >= odds) continue;
      const shape = pickShape(hash2(gx + 61, gy + 37));
      const { left, top, right, bottom } = tuftBounds(shape);
      const [cell, margin] = [world.cell, TUFTS.margin];
      let open = true;
      for (let row = Math.floor(y + top / cell) - margin; open && row <= Math.ceil(y + bottom / cell) + margin; row++) {
        for (
          let column = Math.floor(x + left / cell) - margin;
          column <= Math.ceil(x + right / cell) + margin;
          column++
        ) {
          const covered = row >= Math.floor(y + top / cell) && row <= Math.ceil(y + bottom / cell);
          const under = covered && column >= Math.floor(x + left / cell) && column <= Math.ceil(x + right / cell);
          if (
            !inside(column, row) ||
            !cells[at(column, row)] ||
            (under && !world.mobile && inCopy(world, rooms, column, row)) ||
            rooms.some((room) => row >= room.row && row <= room.row + TUFTS.keys)
          ) {
            open = false;
            break;
          }
        }
      }
      if (open) tufts.push({ x, y, shape, ink: hash2(gx + 7, gy + 71) < 0.5 ? 0 : 1 });
    }
  }

  return { cell: world.cell, columns, rows, horizon, cells, tufts };
};
