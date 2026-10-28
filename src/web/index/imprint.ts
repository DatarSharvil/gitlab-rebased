import type { ArchetypeKey } from './archetype';
import { type GridPoint, smoother } from './stage';

type MonthMark = 'square' | 'x' | 'dot';

export interface ImprintCells {
  count: number;
  perCell: number;
}

const MOST_CELLS = 400;

export const imprintCells = (merged: number): ImprintCells => {
  const perCell = Math.max(1, Math.ceil(merged / MOST_CELLS));
  return { count: Math.ceil(Math.max(0, merged) / perCell), perCell };
};

interface ImprintCell extends GridPoint {
  ring: boolean;
  along: number;
}

interface ImprintFigures {
  archetype: ArchetypeKey | null;
  monthlyMerges: readonly number[];
  monthlyReviews: readonly number[];
}

type Point = readonly [number, number];

const REACH = 13;

const keyOf = (x: number, y: number) => `${x},${y}`;

class CellSet {
  readonly cells = new Map<string, Point>();

  put(x: number, y: number): void {
    if (Math.abs(x) <= REACH && Math.abs(y) <= REACH) this.cells.set(keyOf(x, y), [x, y]);
  }

  del(x: number, y: number): void {
    this.cells.delete(keyOf(x, y));
  }
}

const stroke = (set: CellSet, points: readonly Point[], radius: number): void => {
  points.slice(1).forEach(([bx, by], index) => {
    const [ax, ay] = points[index] as Point;
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 4) + 1;
    for (let step = 0; step <= steps; step++) {
      const x = ax + ((bx - ax) * step) / steps;
      const y = ay + ((by - ay) * step) / steps;
      for (let cx = Math.floor(x - radius - 1); cx <= Math.ceil(x + radius + 1); cx++) {
        for (let cy = Math.floor(y - radius - 1); cy <= Math.ceil(y + radius + 1); cy++) {
          if (Math.hypot(cx - x, cy - y) <= radius) set.put(cx, cy);
        }
      }
    }
  });
};

const disc = (set: CellSet, x: number, y: number, radius: number): void => {
  for (let cx = Math.floor(x - radius); cx <= Math.ceil(x + radius); cx++) {
    for (let cy = Math.floor(y - radius); cy <= Math.ceil(y + radius); cy++) {
      if (Math.hypot(cx - x, cy - y) <= radius) set.put(cx, cy);
    }
  }
};

const scaled = (points: readonly Point[], by: number): Point[] => points.map(([x, y]) => [x * by, y * by]);

const spark = (set: CellSet, cx: number, cy: number, reach: number, fat: number): void => {
  for (let x = -reach; x <= reach; x++) {
    for (let y = -reach; y <= reach; y++) {
      const arm =
        Math.abs(x) <= fat * (1 - Math.abs(y) / reach) + 0.4 || Math.abs(y) <= fat * (1 - Math.abs(x) / reach) + 0.4;
      const inside = Math.abs(x) + Math.abs(y) <= reach * 1.05 || Math.abs(x) <= 0.5 || Math.abs(y) <= 0.5;
      if (arm && inside) set.put(cx + x, cy + y);
    }
  }
};

const DRAW: Record<ArchetypeKey, (set: CellSet) => void> = {
  guardian: (set) => {
    const side = scaled(
      [
        [-6, -8],
        [-8.5, -6.5],
        [-8.5, -2],
        [-11, 0],
        [-8.5, 2],
        [-8.5, 6.5],
        [-6, 8],
      ],
      0.92,
    );
    stroke(set, side, 1.3);
    stroke(
      set,
      side.map(([x, y]) => [-x, y]),
      1.3,
    );
    disc(set, 0, 0, 3);
  },
  mentor: (set) => {
    spark(set, -3, 3, 9, 2.2);
    spark(set, 6, -6, 5, 1.4);
  },
  engine: (set) => {
    const loop: Point[] = Array.from({ length: 301 }, (_, step) => {
      const t = (step / 300) * Math.PI * 2;
      const d = 1 + Math.sin(t) ** 2;
      return [(10 * Math.cos(t)) / d, ((10 * Math.sin(t) * Math.cos(t)) / d) * 1.7];
    });
    stroke(set, loop, 1.3);
  },
  pioneer: (set) => {
    for (let y = -11; y <= 5; y++) {
      const half = y < -3 ? 4.6 * Math.sin((Math.PI * (y + 11.4)) / 16) : 4.6;
      for (let x = -6; x <= 6; x++) if (Math.abs(x) <= half - 0.35) set.put(x, y);
    }
    for (let y = 0; y <= 7; y++) {
      for (let x = -9; x <= 9; x++) if (Math.abs(x) > 4.2 && Math.abs(x) <= 4.6 + 0.62 * y) set.put(x, y);
    }
    set.del(0, -5);
    for (let x = -2; x <= 2; x++) for (let y = -7; y <= -3; y++) if (Math.hypot(x, y + 5) <= 2.1) set.del(x, y);
    for (let y = 6; y <= 11; y++) {
      const flame = Math.max(0, 2.6 * (1 - (y - 6) / 6));
      for (let x = -3; x <= 3; x++) if (Math.abs(x) <= flame && (y + Math.abs(x)) % 2 === 0) set.put(x, y);
    }
  },
  refactorer: (set) => {
    stroke(
      set,
      [
        [-10, -6.5],
        [-4, 0],
        [-10, 6.5],
      ],
      1.35,
    );
    stroke(
      set,
      [
        [10, -6.5],
        [4, 0],
        [10, 6.5],
      ],
      1.35,
    );
    for (let x = -1; x <= 1; x++) for (let y = -6; y <= 6; y++) set.put(x, y);
  },
  artisan: (set) => {
    const k = 0.92;
    stroke(
      set,
      scaled(
        [
          [-5, -8],
          [5, -8],
          [10, -3],
          [0, 10],
          [-10, -3],
          [-5, -8],
        ],
        k,
      ),
      0.95,
    );
    stroke(
      set,
      [
        [-10 * k, -3 * k],
        [10 * k, -3 * k],
      ],
      0.9,
    );
    stroke(
      set,
      [
        [-3 * k, -3 * k],
        [0, 10 * k],
      ],
      0.85,
    );
    stroke(
      set,
      [
        [3 * k, -3 * k],
        [0, 10 * k],
      ],
      0.85,
    );
  },
};

const topFirst = ([ax, ay]: Point, [bx, by]: Point) => ay - by || ax - bx;

const spread = (cells: Point[]): Point[] => {
  const left = [...cells].sort(topFirst);
  const first = left.shift();
  if (!first) return [];
  const order = [first];
  const nearest = left.map(([x, y]) => Math.hypot(x - first[0], y - first[1]));
  while (left.length) {
    let pick = 0;
    nearest.forEach((distance, index) => {
      if (distance > (nearest[pick] ?? 0)) pick = index;
    });
    const [chosen] = left.splice(pick, 1) as [Point];
    nearest.splice(pick, 1);
    order.push(chosen);
    left.forEach(([x, y], index) => {
      nearest[index] = Math.min(nearest[index] ?? Infinity, Math.hypot(x - chosen[0], y - chosen[1]));
    });
  }
  return order;
};

const SYMBOLS = new Map<ArchetypeKey, Point[]>();

const symbolCells = (archetype: ArchetypeKey): readonly Point[] => {
  let cells = SYMBOLS.get(archetype);
  if (!cells) {
    const set = new CellSet();
    DRAW[archetype](set);
    cells = [...set.cells.values()].sort(topFirst);
    SYMBOLS.set(archetype, cells);
  }
  return cells;
};

const SCALE_STEP = 0.02;
const RING_SHARE = 0.4;

const shrunk = (cells: readonly Point[], scale: number): Point[] => {
  const set = new CellSet();
  for (const [x, y] of cells) set.put(Math.round(x * scale), Math.round(y * scale));
  return [...set.cells.values()];
};

const fitted = (symbol: readonly Point[], budget: number): readonly Point[] => {
  if (budget <= 0) return [];
  if (budget >= symbol.length) return symbol;
  let smallest: readonly Point[] = symbol;
  for (let scale = 1 - SCALE_STEP; scale > 0; scale -= SCALE_STEP) {
    const cells = shrunk(symbol, scale);
    if (cells.length < budget) break;
    smallest = cells;
  }
  return spread([...smallest]).slice(0, budget);
};

export const SYMBOL_NAMES: Record<ArchetypeKey, string> = {
  guardian: 'shield',
  mentor: 'sparks',
  engine: 'loop',
  pioneer: 'rocket',
  refactorer: 'chevrons',
  artisan: 'gem',
};

const TILT: Record<ArchetypeKey, number> = {
  guardian: -0.42,
  mentor: 0.38,
  engine: -0.18,
  pioneer: 0.5,
  refactorer: -0.55,
  artisan: 0.28,
};

const QUIET = 0.12;
const BUSY = 0.2;

export const monthMarks = (merges: readonly number[], reviews: readonly number[]): MonthMark[] => {
  const peak = Math.max(1, ...merges, ...reviews);
  return Array.from({ length: 12 }, (_, month) => {
    const shipped = (merges[month] ?? 0) / peak;
    const reviewed = (reviews[month] ?? 0) / peak;
    if (Math.max(shipped, reviewed) < QUIET) return 'dot';
    return shipped >= reviewed ? 'square' : 'x';
  });
};

type Slot = { at: Point; activity: number; main: boolean; full: MonthMark; kind: MonthMark | null };

const SIZE: Record<MonthMark, number> = { dot: 1, square: 4, x: 5 };

const shapeOf = ([x, y]: Point, kind: MonthMark | null): Point[] => {
  if (kind === 'dot') return [[x, y]];
  if (kind === 'square')
    return [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ];
  if (kind === 'x')
    return [
      [x, y],
      [x - 1, y - 1],
      [x + 1, y - 1],
      [x - 1, y + 1],
      [x + 1, y + 1],
    ];
  return [];
};

const RADIUS_X = 12.8;
const RADIUS_Y = 7.4;
const SLOTS = 24;
const EXTRA_RINGS = [1.1, 0.88, 1.2, 0.78, 1.3, 0.7];
const EXTRA_STEPS = 48;

const ellipse =
  (tilt: number) =>
  (angle: number, scale: number): Point => {
    const ex = RADIUS_X * scale * Math.cos(angle);
    const ey = RADIUS_Y * scale * Math.sin(angle);
    return [
      Math.round(ex * Math.cos(tilt) - ey * Math.sin(tilt)),
      Math.round(ex * Math.sin(tilt) + ey * Math.cos(tilt)),
    ];
  };

const slotsOf = ({ monthlyMerges, monthlyReviews }: ImprintFigures, at: (angle: number, scale: number) => Point) => {
  const peak = Math.max(1, ...monthlyMerges, ...monthlyReviews);
  const marks = monthMarks(monthlyMerges, monthlyReviews);
  return Array.from({ length: SLOTS }, (_, slot): Slot => {
    const month = Math.floor(slot / 2);
    const main = slot % 2 === 0;
    const activity = Math.max(monthlyMerges[month] ?? 0, monthlyReviews[month] ?? 0) / peak;
    const full = marks[month] ?? 'dot';
    return {
      at: at((slot / SLOTS) * Math.PI * 2, 1),
      activity: activity + (main ? 0.3 : 0),
      main,
      full,
      kind: main ? full : activity > BUSY ? 'dot' : null,
    };
  });
};

const sizeOf = (slots: readonly Slot[]) => slots.reduce((total, { kind }) => total + (kind ? SIZE[kind] : 0), 0);

const fitRing = (slots: Slot[], budget: number): Slot[] => {
  const quietestFirst = [...slots].sort((a, b) => a.activity - b.activity);
  const degrade = (step: (slot: Slot) => void) => {
    for (const slot of quietestFirst) if (sizeOf(slots) > budget) step(slot);
  };
  degrade((slot) => {
    if (!slot.main) slot.kind = null;
  });
  degrade((slot) => {
    if (slot.kind && slot.kind !== 'dot') slot.kind = 'dot';
  });
  degrade((slot) => {
    slot.kind = null;
  });
  return quietestFirst.reverse();
};

export const imprint = (figures: ImprintFigures, count: number): ImprintCell[] => {
  const want = Math.max(0, Math.floor(count));
  const at = ellipse(figures.archetype ? TILT[figures.archetype] : 0);
  const symbol = figures.archetype ? symbolCells(figures.archetype) : [];
  const slots = slotsOf(figures, at);
  const ringSize = sizeOf(slots);
  const ringBudget = symbol.length ? Math.min(ringSize, Math.round(want * RING_SHARE)) : want;

  const taken = new Set<string>();
  const out: ImprintCell[] = [];
  const free = ([x, y]: Point) => Math.abs(x) <= REACH && Math.abs(y) <= REACH && !taken.has(keyOf(x, y));
  const add = ([x, y]: Point, ring: boolean) => {
    taken.add(keyOf(x, y));
    out.push({ x, y, ring, along: alongOf(x, y) });
  };

  const ring = fitRing(slots, ringBudget);
  for (const point of fitted(symbol, want - sizeOf(ring))) add(point, false);
  for (const { at: centre, kind } of ring) {
    if (!kind) continue;
    let shape = shapeOf(centre, kind);
    if (!shape.every(free)) shape = shapeOf(centre, 'dot');
    if (shape.every(free)) for (const point of shape) add(point, true);
  }
  for (const scale of EXTRA_RINGS) {
    for (let step = 0; step < EXTRA_STEPS && out.length < want; step++) {
      const point = at(((step + 0.5) / EXTRA_STEPS) * Math.PI * 2, scale);
      if (free(point)) add(point, true);
    }
  }
  if (out.length < want) {
    for (const point of nearRing(figures.archetype ? TILT[figures.archetype] : 0)) {
      if (out.length >= want) break;
      if (free(point)) add(point, true);
    }
  }
  return out;
};

const nearRing = (tilt: number): Point[] => {
  const points: { point: Point; off: number }[] = [];
  for (let x = -REACH; x <= REACH; x++) {
    for (let y = -REACH; y <= REACH; y++) {
      const ex = x * Math.cos(tilt) + y * Math.sin(tilt);
      const ey = -x * Math.sin(tilt) + y * Math.cos(tilt);
      points.push({ point: [x, y], off: Math.abs(Math.hypot(ex / RADIUS_X, ey / RADIUS_Y) - 1) });
    }
  }
  return points.sort((a, b) => a.off - b.off || topFirst(a.point, b.point)).map(({ point }) => point);
};

export const RING_SCALE = 0.62;

export const SHIMMER_AXIS = [Math.cos(0.61), Math.sin(0.61)] as const;
export const SHIMMER_REACH = 14 * 1.35;

const alongOf = (x: number, y: number): number => ((x * SHIMMER_AXIS[0] + y * SHIMMER_AXIS[1]) / SHIMMER_REACH + 1) / 2;

export const SHIMMER_START = -0.12;
const SHIMMER_DONE = 1.18;

export const shimmerWave = (played: number): number =>
  SHIMMER_START + (SHIMMER_DONE - SHIMMER_START) * smoother(played);

const SHIMMER_WIDTH = 0.07;

export const shimmerStrength = (wave: number, along: number): number => {
  const strength = Math.exp(-(((wave - along - 0.02) / SHIMMER_WIDTH) ** 2));
  return strength > 0.04 ? strength : 0;
};
