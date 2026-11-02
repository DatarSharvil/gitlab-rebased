import { LAND } from './backdrop';
import type { Rgb } from './palette';
import { checked, type GridPoint, layoutOf } from './stage';
import { HORIZON, type World } from './world';

const BELOW_CAMERA = { wide: 50, narrow: 30 };
const COPY_BELOW_CAMERA = { wide: 26, narrow: -20 };
const COPY_ACROSS = { left: 0.2, right: 0.8 };
const LEAD = { wide: { x: 0.85, above: 56 }, narrow: { x: 0.8, above: 36 } };
const SUN_RADIUS = { wide: 12, narrow: 9 };
const SPAN = { wide: 96, narrow: 135 };
const UNDER = 14;
const ACROSS = 3.2;
const UP = { wide: 3.8, narrow: 1.8 };
const STAR_EVERY = 85;
const HALO = { wide: 70, narrow: 40 };

export const SKY_TOP: Rgb = [21, 18, 48];

export const TREELINE: Rgb = LAND;

const BANDS: readonly (readonly [reach: number, ink: Rgb])[] = [
  [3, [255, 168, 103]],
  [10, [252, 122, 51]],
  [19, [242, 90, 74]],
  [30, [224, 69, 122]],
  [44, [193, 63, 134]],
  [59, [142, 58, 151]],
  [77, [91, 50, 144]],
  [99, [58, 42, 114]],
  [126, [39, 32, 85]],
  [165, [28, 24, 64]],
  [Number.POSITIVE_INFINITY, SKY_TOP],
];

const SUN: readonly Rgb[] = [
  [255, 247, 238],
  [255, 230, 204],
  [255, 201, 158],
];

const WARM_CLOUD: readonly Rgb[] = [
  [90, 46, 126],
  [255, 143, 184],
  [193, 63, 134],
  [58, 36, 102],
  [122, 58, 140],
];

const COOL_CLOUD: readonly Rgb[] = [
  [44, 37, 96],
  [165, 138, 230],
  [75, 61, 140],
  [34, 29, 76],
  [58, 49, 112],
];

const STREAK = {
  warm: [[255, 143, 184] as Rgb, [142, 58, 151] as Rgb],
  cool: [[111, 98, 176] as Rgb, [58, 49, 112] as Rgb],
};

const MOON = { rim: [246, 238, 255] as Rgb, face: [212, 191, 245] as Rgb, shade: [165, 138, 230] as Rgb };

const PLANET = {
  ring: [255, 154, 203] as Rgb,
  ringEdge: [193, 63, 134] as Rgb,
  lit: [228, 219, 255] as Rgb,
  face: [165, 138, 230] as Rgb,
  dark: [119, 89, 194] as Rgb,
};

const RIMS: readonly Rgb[] = [
  [252, 109, 38],
  [193, 63, 134],
  [91, 50, 144],
];

export const STAR_INKS: readonly Rgb[] = [
  [243, 241, 248],
  [201, 188, 242],
  [255, 154, 203],
  [255, 201, 166],
  [243, 241, 248],
  [165, 138, 230],
];

export interface Star extends GridPoint {
  kind: 0 | 1 | 2 | 3;
  ink: Rgb;
  phase: number;
  pace: number;
}

export interface Glint extends GridPoint {
  phase: number;
  pace: number;
}

export interface Sky {
  columns: number;
  rows: number;
  span: number;
  pixels: Uint8ClampedArray;
  stars: readonly Star[];
  halo: readonly Glint[];
}

export interface Cover {
  camera: number;
  lead: GridPoint;
}

export const coverOf = ({ columns, mobile }: World): Cover => {
  const layout = layoutOf(mobile);
  const lead = LEAD[layout];
  return {
    camera: HORIZON - BELOW_CAMERA[layout],
    lead: { x: Math.round(columns * lead.x), y: HORIZON - lead.above },
  };
};

export const seeded = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

interface Painting {
  columns: number;
  rows: number;
  put: (x: number, y: number, ink: Rgb) => void;
}

const paintBands = ({ columns, rows, put }: Painting, sunX: number, radius: number, up: number) => {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const reach = Math.hypot((x - sunX) / ACROSS, Math.max(0, HORIZON - y) * up);
      let band = 0;
      while (reach >= radius + (BANDS[band]?.[0] ?? Number.POSITIVE_INFINITY)) band++;
      const into = reach - radius - (BANDS[band - 1]?.[0] ?? 0);
      const softened = band > 0 && ((into < 2 && checked(x, y)) || (into < 3.5 && x % 2 === 0 && y % 2 === 0));
      put(x, y, BANDS[softened ? band - 1 : band]?.[1] ?? SKY_TOP);
    }
  }
};

const paintSun = ({ put }: Painting, sunX: number, radius: number) => {
  const centre = HORIZON - 4;
  for (let y = centre - radius; y <= HORIZON + 4; y++) {
    for (let x = sunX - radius; x <= sunX + radius; x++) {
      const off = Math.hypot(x - sunX, y - centre);
      if (off > radius) continue;
      if ((off > radius - 1 || y > HORIZON - 3) && !checked(x, y)) continue;
      const height = (centre - y) / radius + 0.35;
      put(x, y, SUN[height > 0.55 ? 0 : height > 0.25 ? 1 : 2] ?? SKY_TOP);
    }
  }
};

const paintCloud = ({ put }: Painting, cx: number, cy: number, width: number, inks: readonly Rgb[], seed: number) => {
  const random = seeded(seed);
  const puffs = 4 + Math.floor(random() * 3);
  const shapes: [number, number, number, number][] = [];
  for (let puff = 0; puff < puffs; puff++) {
    const across = width * (0.16 + random() * 0.12);
    shapes.push([
      cx + (puff / (puffs - 1) - 0.5) * width * 0.7,
      cy - 1 - random() * across * 0.5,
      across,
      across * (0.55 + random() * 0.2),
    ]);
  }
  shapes.push([cx, cy + 1, width * 0.55, 4]);
  const inside = (x: number, y: number) =>
    y <= cy + 2 && shapes.some(([px, py, rx, ry]) => ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2 <= 1);
  const [body, top, under, base, fleck] = inks;
  for (let y = Math.floor(cy - width * 0.5); y <= cy + 3; y++) {
    for (let x = Math.floor(cx - width * 0.8); x <= Math.ceil(cx + width * 0.8); x++) {
      if (!inside(x, y)) continue;
      const ink = !inside(x, y - 1)
        ? top
        : !inside(x, y - 2)
          ? under
          : !inside(x, y + 1)
            ? base
            : (x * 7 + y * 3) % 11 === 0
              ? fleck
              : body;
      if (ink) put(x, y, ink);
    }
  }
};

const paintStreak = ({ put }: Painting, cx: number, cy: number, length: number, inks: readonly Rgb[], seed: number) => {
  const random = seeded(seed);
  for (let row = 0; row < 2; row++) {
    const ink = inks[row];
    let x = cx - length / 2 + row * 3;
    while (ink && x < cx + length / 2 - row * 4) {
      const run = 3 + Math.floor(random() * (row ? 6 : 10));
      for (let step = 0; step < run && x + step < cx + length / 2; step++) put(x + step, cy + row, ink);
      x += run + 1 + Math.floor(random() * 3);
    }
  }
};

const paintMoon = ({ put }: Painting, mx: number, my: number, radius: number) => {
  for (let y = my - radius; y <= my + radius; y++) {
    for (let x = mx - radius; x <= mx + radius; x++) {
      const lit = Math.hypot(x - mx, y - my);
      const bite = Math.hypot(x - (mx + radius * 0.5), y - (my - radius * 0.32));
      if (lit > radius || bite < radius * 0.86) continue;
      const rim = Math.hypot(x - 1 - mx, y + 1 - my) > radius;
      put(x, y, rim ? MOON.rim : !checked(x, y) && bite < radius * 1.2 ? MOON.shade : MOON.face);
    }
  }
};

const paintPlanet = ({ put }: Painting, cx: number, cy: number, radius: number) => {
  for (let dx = -radius - 4; dx <= radius + 4; dx++) {
    put(cx + dx, cy + Math.round(dx * 0.25), Math.abs(dx) > radius + 2 ? PLANET.ringEdge : PLANET.ring);
  }
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (Math.hypot(x - cx, y - cy) > radius + 0.3 || y === cy + Math.round((x - cx) * 0.25)) continue;
      put(x, y, x < cx && y < cy ? PLANET.lit : x > cx || y > cy ? PLANET.dark : PLANET.face);
    }
  }
};

const paintTreeline = ({ columns, rows, put }: Painting, sunX: number, radius: number, mobile: boolean) => {
  const random = seeded(31);
  const tops = new Array<number>(columns).fill(rows);
  for (let x = 0; x < columns; x += 1 + Math.floor(random() * 3)) {
    const fromSun = Math.abs(x - sunX);
    if (fromSun < radius + 3) continue;
    const near = (fromSun - radius) / (radius * 2);
    const height = Math.round((near < 1 ? 2 + near * 4 + random() * 2 : 5 + random() * 9) * (mobile ? 0.75 : 1));
    const half = Math.max(2, Math.round(height * 0.45));
    for (let dx = -half; dx <= half; dx++) {
      const top = HORIZON + 1 - Math.round(height * (1 - Math.abs(dx) / (half + 1)));
      if (x + dx >= 0 && x + dx < columns) tops[x + dx] = Math.min(tops[x + dx] ?? rows, top);
    }
  }
  for (let x = 0; x < columns; x++) {
    const top = Math.min(tops[x] ?? rows, HORIZON + 1);
    const fromSun = Math.abs(x - sunX);
    const rim = RIMS[fromSun < radius * 2 ? 0 : fromSun < radius * 5 ? 1 : 2] ?? TREELINE;
    for (let y = top; y < rows; y++) put(x, y, y === top ? rim : TREELINE);
  }
};

const starsOf = (columns: number, mobile: boolean, sunX: number, radius: number): Star[] => {
  const random = seeded(77);
  const lowest = HORIZON - Math.round(SPAN[layoutOf(mobile)] * 0.28);
  const wanted = Math.round((columns * lowest) / STAR_EVERY);
  const copy = {
    left: mobile ? 0 : columns * COPY_ACROSS.left,
    right: mobile ? columns : columns * COPY_ACROSS.right,
    below: HORIZON - BELOW_CAMERA[layoutOf(mobile)] + COPY_BELOW_CAMERA[layoutOf(mobile)],
  };
  const stars: Star[] = [];
  for (let tried = 0; stars.length < wanted && tried < wanted * 20; tried++) {
    const x = random() * columns;
    const y = 1 + random() * (lowest - 1);
    const pick = random();
    const kind = pick < 0.74 ? 0 : pick < 0.92 ? 1 : pick < 0.98 ? 2 : 3;
    if (kind && x > copy.left && x < copy.right && y < copy.below) continue;
    if (Math.hypot((x - sunX) / ACROSS, (HORIZON - y) * 1.6) < radius + 40) continue;
    const ink = STAR_INKS[Math.floor(random() * STAR_INKS.length)] ?? SKY_TOP;
    stars.push({ x, y, kind, ink, phase: random() * 6.3, pace: 0.7 + random() * 2.6 });
  }
  return stars;
};

const haloOf = (mobile: boolean, sunX: number, radius: number): Glint[] => {
  const random = seeded(78);
  return Array.from({ length: HALO[layoutOf(mobile)] }, () => {
    const angle = Math.PI * (0.04 + random() * 0.92);
    const out = radius + 2 + random() * 12;
    return {
      x: sunX + Math.cos(angle) * out * 1.6,
      y: HORIZON - 4 - Math.sin(angle) * out * 0.9,
      phase: random() * 6.3,
      pace: 0.3 + random() * 0.9,
    };
  });
};

const at = (columns: number, fraction: number) => Math.round(columns * fraction);

const paintObjects = (painting: Painting, mobile: boolean) => {
  const { columns } = painting;
  const wide = (fraction: number) => Math.max(14, at(columns, fraction));
  const above = (rows: number) => HORIZON - rows;
  if (mobile) {
    paintCloud(painting, at(columns, 0.16), above(18), wide(0.3), WARM_CLOUD, 5);
    paintCloud(painting, at(columns, 0.86), above(27), wide(0.26), WARM_CLOUD, 9);
    paintStreak(painting, at(columns, 0.55), above(46), wide(0.5), STREAK.cool, 3);
    paintStreak(painting, at(columns, 0.3), above(10), wide(0.4), STREAK.warm, 4);
    paintMoon(painting, at(columns, 0.16), above(38), 5);
    paintPlanet(painting, at(columns, 0.5), above(40), 2);
    return;
  }
  paintCloud(painting, at(columns, 0.07), above(11), wide(0.1), WARM_CLOUD, 5);
  paintCloud(painting, at(columns, 0.9), above(36), wide(0.11), WARM_CLOUD, 9);
  paintCloud(painting, at(columns, 0.12), above(56), wide(0.07), COOL_CLOUD, 13);
  paintStreak(painting, at(columns, 0.9), above(98), wide(0.14), STREAK.cool, 3);
  paintStreak(painting, at(columns, 0.7), above(18), wide(0.16), STREAK.warm, 4);
  paintStreak(painting, at(columns, 0.2), above(13), wide(0.14), STREAK.warm, 6);
  paintMoon(painting, at(columns, 0.92), above(80), 7);
  paintPlanet(painting, at(columns, 0.1), above(84), 3);
};

export const skyOf = ({ columns, mobile }: Pick<World, 'columns' | 'mobile'>): Sky => {
  const rows = HORIZON + UNDER;
  const pixels = new Uint8ClampedArray(columns * rows * 4);
  const put = (x: number, y: number, [r, g, b]: Rgb) => {
    const [column, row] = [Math.round(x), Math.round(y)];
    if (column < 0 || row < 0 || column >= columns || row >= rows) return;
    pixels.set([r, g, b, 255], (row * columns + column) * 4);
  };
  const painting = { columns, rows, put };
  const sunX = at(columns, 0.5);
  const radius = SUN_RADIUS[layoutOf(mobile)];
  paintBands(painting, sunX, radius, UP[layoutOf(mobile)]);
  paintSun(painting, sunX, radius);
  paintObjects(painting, mobile);
  paintTreeline(painting, sunX, radius, mobile);
  return {
    columns,
    rows,
    span: SPAN[layoutOf(mobile)],
    pixels,
    stars: starsOf(columns, mobile, sunX, radius),
    halo: haloOf(mobile, sunX, radius),
  };
};
