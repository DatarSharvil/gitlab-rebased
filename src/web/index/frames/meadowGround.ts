import { BG, type Rgb } from '../palette';
import type { ArtPixel } from '../stage';
import type { Rhythm } from './meadowFrame';

interface MeadowInks {
  grass: Rgb;
  thicket: Rgb;
  blade: Rgb;
  petal: Rgb;
  cream: Rgb;
  wood: Rgb;
}

const BASE: MeadowInks = {
  grass: [50, 42, 80],
  thicket: [59, 48, 99],
  blade: [106, 83, 168],
  petal: [215, 163, 201],
  cream: [240, 230, 216],
  wood: [90, 75, 92],
};

export const MEADOW_INKS: Record<Rhythm, MeadowInks> = {
  morning: {
    grass: [77, 46, 92],
    thicket: [95, 53, 115],
    blade: [155, 97, 146],
    petal: [243, 166, 196],
    cream: [255, 226, 194],
    wood: [107, 81, 89],
  },
  afternoon: BASE,
  evening: {
    grass: [42, 38, 62],
    thicket: [48, 41, 74],
    blade: [81, 66, 123],
    petal: [139, 107, 132],
    cream: [143, 137, 132],
    wood: [62, 52, 71],
  },
  steady: BASE,
  new: BASE,
};

const LAVENDER_PETAL: Rgb = [165, 138, 230];

const FIELD = {
  left: -45,
  right: 44,
  top: -75,
  bottom: -4,
  middle: -30,
  deeper: 1.6,
  roundness: 4,
  ragged: 0.3,
  dither: 0.1,
} as const;
const GLADE = { x: 0, y: -31, rx: 39, ry: 24, rim: 1.12 } as const;
const LABEL_BAND = { left: -31, right: 31, top: -14, bottom: -4 } as const;
const STAMPS = { across: 7, down: 5, flower: 0.17, tuft: 0.31, mound: 0.35 } as const;

type Cells = readonly (readonly [x: number, y: number])[];

const TUFT: Cells = [
  [0, 2],
  [0, 1],
  [0, 0],
  [2, 2],
  [2, 1],
  [4, 2],
  [4, 1],
  [4, 0],
];
const MOUND: Cells = [
  [1, 0],
  [2, 0],
  [3, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [3, 1],
  [4, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 2],
  [4, 2],
];

const FENCES = [
  { from: -45, posts: [0, 5, 11] },
  { from: 32, posts: [0, 5, 11] },
] as const;
const FENCE = { width: 13, rails: [-12, -9], top: -14, bottom: -7 } as const;

const hash = (a: number, b: number, seed: number) => {
  let n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 2147483647)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) & 0xffff) / 65536;
};

const eased = (t: number) => t * t * (3 - 2 * t);

const noise = (x: number, y: number, seed: number) => {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [eased(x - x0), eased(y - y0)];
  const [a, b, c, d] = [hash(x0, y0, seed), hash(x0 + 1, y0, seed), hash(x0, y0 + 1, seed), hash(x0 + 1, y0 + 1, seed)];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

const checked = (x: number, y: number) => (((x + y) % 2) + 2) % 2 === 0;

const gladeReach = (x: number, y: number) => ((x - GLADE.x) / GLADE.rx) ** 2 + ((y - GLADE.y) / GLADE.ry) ** 2;

const inRect = (x: number, y: number, r: { left: number; right: number; top: number; bottom: number }, grow = 0) =>
  x >= r.left - grow && x <= r.right + grow && y >= r.top - grow && y <= r.bottom + grow;

const open = (x: number, y: number) =>
  gladeReach(x, y) <= 1 ||
  inRect(x, y, LABEL_BAND) ||
  ((gladeReach(x, y) <= GLADE.rim || inRect(x, y, LABEL_BAND, 1)) && checked(x, y));

const inField = (x: number, y: number) => {
  if (x < FIELD.left || x > FIELD.right || y < FIELD.top || y > FIELD.bottom) return false;
  if (y > FIELD.bottom - 2 && !checked(x, y)) return false;
  const [cx, cy] = [(FIELD.left + FIELD.right) / 2, FIELD.middle];
  const rx = (FIELD.right - FIELD.left) / 2 + 1;
  const ry = y < cy ? cy - FIELD.top + 1 : (FIELD.bottom - cy) * FIELD.deeper;
  const reach = (Math.abs(x - cx) / rx) ** FIELD.roundness + (Math.abs(y - cy) / ry) ** FIELD.roundness;
  const edge = 1 - FIELD.ragged * noise(x / 6, y / 6, 13);
  return reach <= edge - FIELD.dither || (reach <= edge && checked(x, y));
};

const fenceAt = (x: number, y: number) =>
  FENCES.some(({ from, posts }) => {
    const along = x - from;
    if (along < 0 || along >= FENCE.width) return false;
    const post = posts.some((at) => along === at || along === at + 1) && y >= FENCE.top && y <= FENCE.bottom;
    return post || FENCE.rails.some((rail) => rail === y);
  });

export const fencePixels = (rhythm: Rhythm): ArtPixel[] =>
  FENCES.flatMap(({ from }) =>
    Array.from({ length: FENCE.width * (FENCE.bottom - FENCE.top + 1) }, (_, index) => ({
      x: from + (index % FENCE.width),
      y: FENCE.top + Math.floor(index / FENCE.width),
    })).filter(({ x, y }) => fenceAt(x, y)),
  ).map(({ x, y }) => ({ x, y, colour: MEADOW_INKS[rhythm].wood }));

export const meadowGround = (rhythm: Rhythm): ArtPixel[] => {
  const inks = MEADOW_INKS[rhythm];
  const field = new Map<string, Rgb>();
  const grassy = (x: number, y: number) => inField(x, y) && !open(x, y) && !fenceAt(x, y);
  for (let y = FIELD.top; y <= FIELD.bottom; y++) {
    for (let x = FIELD.left; x <= FIELD.right; x++) {
      if (!grassy(x, y)) continue;
      field.set(`${x},${y}`, noise(x / 9, y / 7, 15) > 0.58 && checked(x, y) ? inks.thicket : inks.grass);
    }
  }
  const stamp = (cells: Cells, x: number, y: number, colour: Rgb) => {
    if (!cells.every(([dx, dy]) => field.has(`${x + dx},${y + dy}`))) return;
    for (const [dx, dy] of cells) field.set(`${x + dx},${y + dy}`, colour);
  };
  for (let gy = FIELD.top + 1; gy <= FIELD.bottom; gy += STAMPS.down) {
    for (let gx = FIELD.left; gx <= FIELD.right; gx += STAMPS.across) {
      const x = gx + Math.floor(hash(gx, gy, 9) * 4);
      const y = gy + Math.floor(hash(gx, gy, 8) * 2);
      const roll = hash(gx, gy, 4);
      if (roll < STAMPS.flower) {
        const petal = [inks.petal, inks.cream, LAVENDER_PETAL][Math.floor(hash(gx, gy, 41) * 3)] ?? inks.petal;
        if (field.has(`${x},${y}`) && field.has(`${x},${y + 1}`)) {
          field.set(`${x},${y}`, petal);
          field.set(`${x},${y + 1}`, inks.blade);
        }
      } else if (roll < STAMPS.tuft) stamp(TUFT, x, y, inks.blade);
      else if (roll < STAMPS.mound) stamp(MOUND, x, y, inks.thicket);
    }
  }
  const clearing: ArtPixel[] = [];
  for (let y = FIELD.top; y <= FIELD.bottom; y++) {
    for (let x = FIELD.left; x <= FIELD.right; x++) {
      if (inField(x, y) && open(x, y) && !fenceAt(x, y)) clearing.push({ x, y, colour: BG });
    }
  }
  const grass = [...field].map(([at, colour]) => {
    const [x, y] = at.split(',').map(Number) as [number, number];
    return { x, y, colour };
  });
  return [...clearing, ...grass];
};
