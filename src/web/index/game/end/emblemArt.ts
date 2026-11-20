// ART3 from the 2026-11-20 handoff; its camera faces front, so only square front faces are drawn.
import type { ArchetypeKey } from '../../archetype';
import type { Raster } from './drawList';

const TAU = Math.PI * 2;
const OMEGA = Math.PI / 4;
const S = 24;
const DEPTH = 3;

const md = (a: number, n: number) => ((a % n) + n) % n;

type Point = readonly [number, number];

const inPoly = (x: number, y: number, poly: readonly Point[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as Point;
    const [xj, yj] = poly[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const SHIELD: Point[] = [
  [-0.9, -0.82],
  [0, -0.98],
  [0.9, -0.82],
  [0.9, 0.02],
  [0.62, 0.55],
  [0, 0.98],
  [-0.62, 0.55],
  [-0.9, 0.02],
];
const SHIELD_INNER = SHIELD.map(([x, y]): Point => [x * 0.78, y * 0.78 - 0.02]);
const BOLT: Point[] = [
  [0.28, -1],
  [-0.72, 0.12],
  [-0.08, 0.12],
  [-0.34, 1],
  [0.74, -0.24],
  [0.1, -0.24],
  [0.52, -1],
];
const BOLT_INNER: Point[] = [
  [0.2, -0.78],
  [-0.42, 0.02],
  [0.04, 0.02],
  [-0.1, 0.7],
  [0.42, -0.12],
  [0.04, -0.12],
  [0.3, -0.78],
];
const MOUNT: Point[] = [
  [-0.98, 0.92],
  [-0.5, 0.05],
  [-0.24, 0.28],
  [0, -0.3],
  [0.5, 0.42],
  [0.72, 0.22],
  [0.98, 0.92],
];
const SNOW: Point[] = [
  [-0.2, 0.02],
  [0, -0.3],
  [0.2, 0.04],
  [0.1, -0.06],
  [0, 0.04],
  [-0.1, -0.06],
];
const LEMNISCATE = Array.from({ length: 260 }, (_, i) => {
  const t = (i / 260) * TAU;
  const s = 1 + Math.sin(t) * Math.sin(t);
  return [(0.94 * Math.cos(t)) / s, ((0.94 * Math.sin(t) * Math.cos(t)) / s) * 1.7, t] as const;
});

const in4 = (u: number, v: number, cx: number, cy: number, r: number, e: number) =>
  (Math.abs(u - cx) / r) ** e + (Math.abs(v - cy) / r) ** e <= 1;

const sparkle = (u: number, v: number, cx: number, cy: number, r: number, tone: number, e: number) => {
  if (!in4(u, v, cx, cy, r, e)) return -1;
  if (Math.hypot(u - cx, v - cy) <= r * (r < 0.45 ? 0.22 : 0.15)) return 3;
  if (r >= 0.5 && in4(u, v, cx, cy, r * 0.5, e)) return 2;
  return tone;
};

/** A cell's tone: -1 empty, 0 shade, 1 body, 2 lit inlay, 3 core. */
type Shape = (u: number, v: number, t: number, x: number, y: number) => number;

const SHAPES: Record<ArchetypeKey, Shape> = {
  guardian: (u, v, t) => {
    if (!inPoly(u, v, SHIELD)) return -1;
    if (Math.hypot(u, v + 0.12) <= 0.13) return 3;
    const vert = Math.abs(u) <= 0.085 && v >= -0.72 && v <= 0.78;
    const hor = Math.abs(v + 0.12) <= 0.085 && Math.abs(u) <= 0.66;
    if (vert || hor) {
      const d = vert && hor ? 0 : vert ? Math.abs(v + 0.12) : Math.abs(u);
      return Math.abs(d - md((t / 8) * 3, 1) * 0.78) < 0.1 ? 3 : 2;
    }
    return inPoly(u, v, SHIELD_INNER) ? 1 : 0;
  },
  engine: (u, v, t) => {
    if (!inPoly(u, v, BOLT)) return -1;
    if (Math.abs(v - (md((t / 8) * 3, 1) * 2.3 - 1.15)) < 0.13) return 3;
    return inPoly(u, v, BOLT_INNER) ? 2 : 1;
  },
  mentor: (u, v, t) => {
    const bob = 0.5 + 0.5 * Math.sin(t * OMEGA * 2);
    const small = sparkle(u, v, 0.52, -0.5 - 0.05 * bob, 0.44, 2, 0.78);
    return small >= 0 ? small : sparkle(u, v, -0.22, 0.2, 0.8, 1, 0.5);
  },
  pioneer: (u, v, t) => {
    if (inPoly(u, v, MOUNT)) {
      if (inPoly(u, v, SNOW)) return 2;
      return Math.abs(u * 0.9 - v * 0.45 - (md((t / 8) * 2, 1) * 2.6 - 1.3)) < 0.07 ? 2 : 1;
    }
    if (u >= -0.045 && u <= 0.055 && v >= -0.94 && v <= -0.28) return 1;
    if (u > 0.055 && u <= 0.78) {
      const k = (u - 0.055) / 0.725;
      const top = -0.95 + k * 0.3 + 0.05 * Math.sin(u * 10 - t * OMEGA * 4);
      if (v >= top && v <= top + 0.52 * (1 - k)) return k < 0.12 ? 3 : 2;
    }
    return -1;
  },
  refactorer: (u, v, t) => {
    let best = 9;
    let at = 0;
    for (const [px, py, pt] of LEMNISCATE) {
      const d = Math.hypot(u - px, v - py);
      if (d < best) {
        best = d;
        at = pt;
      }
    }
    if (best > 0.17) return -1;
    const head = md((t / 8) * 2, 1) * TAU;
    const near = Math.min(
      Math.min(md(at - head, TAU), md(head - at, TAU)),
      Math.min(md(at - head - Math.PI, TAU), md(head + Math.PI - at, TAU)),
    );
    if (near < 0.2) return 3;
    if (near < 0.5) return 2;
    return best < 0.05 ? 2 : 1;
  },
  artisan: (_u, _v, t, x, y) => {
    if (Math.abs(x - 11.5) + Math.abs(y - 11.5) > 11.8) return -1;
    const a = md(x + y - t * 2, 4) < 2;
    const b = md(x - y + t * 2, 4) < 2;
    return a && b ? 3 : a || b ? 2 : 1;
  },
};

const gridOf = (key: ArchetypeKey, t: number): number[][] =>
  Array.from({ length: S }, (_, y) =>
    Array.from({ length: S }, (_, x) => {
      const u = ((x - (S - 1) / 2) / ((S - 1) / 2)) * 0.98;
      const v = ((y - (S - 1) / 2) / ((S - 1) / 2)) * 0.98;
      return SHAPES[key](u, v, t, x, y);
    }),
  );

type Rgb = [number, number, number];

const rgbOf = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
};

const ramp = (stops: readonly Rgb[], t: number): Rgb => {
  let q = md(t, 2);
  if (q > 1) q = 2 - q;
  q = Math.max(0, Math.min(0.999, q)) * (stops.length - 1);
  const i = Math.floor(q);
  return mix(stops[i] as Rgb, stops[i + 1] as Rgb, q - i);
};

/** The kit's integer hash, kept exact so the moving pixels land where the handoff's do. */
const hs = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

const BAY = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;
const bayer = (x: number, y: number) => (BAY[y & 3] as readonly number[])[x & 3] as number;

type Background = 'orange' | 'ember' | 'halftone' | 'code' | 'purple' | 'pastel';

interface Palette {
  stops?: readonly Rgb[];
  diag?: readonly Rgb[];
  chrome?: boolean;
  rim: readonly Rgb[];
  background: Background;
  shadow: Rgb;
  specks: readonly [Rgb, Rgb];
  sheen?: boolean;
  glitter?: boolean;
}

const hexes = (...list: string[]) => list.map(rgbOf);
const pair = (a: string, b: string): [Rgb, Rgb] => [rgbOf(a), rgbOf(b)];

const PALETTES: Record<ArchetypeKey, Palette> = {
  engine: {
    stops: hexes('#d2330a', '#ff8a2a', '#fff1d2'),
    rim: hexes('#fff6c0', '#ffd36a', '#ff9a3a'),
    background: 'orange',
    shadow: rgbOf('#c0401a'),
    specks: pair('#ffd08a', '#fff0b0'),
  },
  mentor: {
    stops: hexes('#7a3fb8', '#ff9ad0', '#fff3f8'),
    rim: hexes('#ffe0a8', '#ff7fc0', '#9a6dff'),
    background: 'ember',
    shadow: rgbOf('#2a1050'),
    specks: pair('#ffd9a0', '#ffffff'),
  },
  guardian: {
    chrome: true,
    stops: hexes('#222d66', '#7f9be8', '#ffffff'),
    rim: hexes('#ffffff', '#ffc8f0', '#8fd0ff'),
    background: 'halftone',
    shadow: rgbOf('#7a7f8c'),
    specks: pair('#ffffff', '#bfd0ff'),
    sheen: true,
  },
  refactorer: {
    diag: hexes('#8ff5cc', '#b8c6ff', '#a98cff', '#ffa8e6', '#ffe3f2'),
    rim: hexes('#ffffff', '#bfe8ff', '#ffd0f0'),
    background: 'code',
    shadow: rgbOf('#000000'),
    specks: pair('#ffffff', '#bfe8ff'),
    glitter: true,
  },
  artisan: {
    stops: hexes('#7d5ff0', '#d9c4ff', '#ffffff'),
    rim: hexes('#ffffff', '#ffc8f0', '#9fd8ff'),
    background: 'purple',
    shadow: rgbOf('#22105a'),
    specks: pair('#ffc8f0', '#ffffff'),
    sheen: true,
  },
  pioneer: {
    stops: hexes('#4a3ba8', '#8a78e8', '#f3e9ff'),
    rim: hexes('#ffffff', '#ffc8ec', '#bfe8ff'),
    background: 'pastel',
    shadow: rgbOf('#8d82c8'),
    specks: pair('#ffffff', '#a98cff'),
    sheen: true,
  },
};

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

class Canvas {
  readonly data: Uint8ClampedArray;

  constructor(
    readonly size: number,
    from?: Uint8ClampedArray,
  ) {
    this.data = from ? new Uint8ClampedArray(from) : new Uint8ClampedArray(size * size * 4);
  }

  /** Fills every pixel whose centre the rectangle covers: the kit's fractional rectangles, without antialiasing. */
  rect(x: number, y: number, w: number, h: number, [r, g, b]: Rgb) {
    const x0 = Math.max(0, Math.ceil(x - 0.5));
    const x1 = Math.min(this.size, Math.ceil(x + w - 0.5));
    const y0 = Math.max(0, Math.ceil(y - 0.5));
    const y1 = Math.min(this.size, Math.ceil(y + h - 0.5));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const o = (py * this.size + px) * 4;
        this.data[o] = r;
        this.data[o + 1] = g;
        this.data[o + 2] = b;
        this.data[o + 3] = 255;
      }
    }
  }

  disc(cx: number, cy: number, radius: number, colour: Rgb) {
    for (let py = Math.floor(cy - radius); py <= Math.ceil(cy + radius); py++)
      for (let px = Math.floor(cx - radius); px <= Math.ceil(cx + radius); px++)
        if (Math.hypot(px + 0.5 - cx, py + 0.5 - cy) <= radius) this.rect(px, py, 1, 1, colour);
  }

  /** White laid over at a per-pixel alpha, the kit's sheen. */
  lighten(alphaAt: (x: number, y: number) => number) {
    for (let py = 0; py < this.size; py++) {
      for (let px = 0; px < this.size; px++) {
        const a = alphaAt(px + 0.5, py + 0.5);
        if (a <= 0) continue;
        const o = (py * this.size + px) * 4;
        for (let c = 0; c < 3; c++) this.data[o + c] = Math.round(this.data[o + c]! + (255 - this.data[o + c]!) * a);
      }
    }
  }
}

const GLYPHS: Record<string, readonly string[]> = {
  '[': ['110', '100', '100', '100', '110'],
  ']': ['011', '001', '001', '001', '011'],
  '/': ['001', '001', '010', '100', '100'],
  '\\': ['100', '100', '010', '001', '001'],
  '<': ['001', '010', '100', '010', '001'],
  '>': ['100', '010', '001', '010', '100'],
  '=': ['000', '111', '000', '111', '000'],
  '{': ['011', '010', '110', '010', '011'],
  '}': ['110', '010', '011', '010', '110'],
  ';': ['000', '010', '000', '010', '100'],
  '(': ['010', '100', '100', '100', '010'],
  ')': ['010', '001', '001', '001', '010'],
  '-': ['000', '000', '111', '000', '000'],
};
const GLYPH_KEYS = Object.keys(GLYPHS);

const glyph = (canvas: Canvas, x: number, y: number, char: string, colour: Rgb, unit: number) => {
  const rows = GLYPHS[char] ?? [];
  rows.forEach((row, j) => {
    for (let i = 0; i < 3; i++) if (row[i] === '1') canvas.rect(x + i * unit, y + j * unit, unit, unit, colour);
  });
};

const tint = (c: Rgb, n: number, light: Rgb, dark: Rgb, k: number) =>
  mix(c, n > 0.5 ? light : dark, Math.abs(n - 0.5) * k);

const PASTEL = hexes('#b6f7d2', '#d4defe', '#b5a8ff', '#fbc0ee', '#fff0b8', '#c2f7e0', '#d2ecff', '#f8c4f2');
const PURPLE: readonly (readonly [number, Rgb])[] = [
  [0, rgbOf('#8d62ff')],
  [0.4, rgbOf('#6a3df0')],
  [0.75, rgbOf('#4a22c0')],
  [1, rgbOf('#26126e')],
];
const EMBER: readonly (readonly [number, Rgb])[] = [
  [0, rgbOf('#fbb683')],
  [0.26, rgbOf('#f7727f')],
  [0.5, rgbOf('#ee4f93')],
  [0.72, rgbOf('#8a3a9e')],
  [1, rgbOf('#26146a')],
];

const along = (stops: readonly (readonly [number, Rgb])[], t: number): Rgb => {
  let i = 0;
  while (i < stops.length - 2 && t > (stops[i + 1] as readonly [number, Rgb])[0]) i++;
  const [o0, c0] = stops[i] as readonly [number, Rgb];
  const [o1, c1] = stops[i + 1] as readonly [number, Rgb];
  return mix(c0, c1, (t - o0) / (o1 - o0));
};

const backgrounds = new Map<string, Uint8ClampedArray>();

const backgroundOf = (size: number, key: ArchetypeKey, shadow = true): Uint8ClampedArray => {
  const known = backgrounds.get(`${key}:${size}:${shadow}`);
  if (known) return known;
  const pal = PALETTES[key];
  const canvas = new Canvas(size);
  const u = size / 128;
  const px = u;
  const blocks = (paint: (x: number, y: number) => Rgb) => {
    for (let y = 0; y < size; y += px) for (let x = 0; x < size; x += px) canvas.rect(x, y, px, px, paint(x, y));
  };
  switch (pal.background) {
    case 'pastel':
      blocks((x, y) => {
        const t = (x * 0.8 + y) / (size * 1.8) + 0.13 * Math.sin(((x - y) / size) * Math.PI * 3.2);
        const c = ramp(PASTEL, Math.max(0, Math.min(1, t)) * 0.96);
        return tint(c, hs(x / px, y / px, 3), WHITE, rgbOf('#8a7cff'), 0.3);
      });
      break;
    case 'purple':
      blocks((x, y) => {
        const t = Math.max(
          0,
          Math.min(1, (x * 0.6 + y * 0.85) / (size * 1.2) - 0.08 + 0.06 * Math.sin(((x - y) / size) * 3)),
        );
        const glow = Math.max(0, 1 - Math.hypot(x - size * 0.28, y - size * 0.22) / (size * 0.45)) ** 2 * 0.22;
        return tint(mix(along(PURPLE, t), WHITE, glow), hs(x / px, y / px, 3), WHITE, BLACK, 0.2);
      });
      break;
    case 'orange': {
      const dark = rgbOf('#d44a22');
      canvas.rect(0, 0, size, size, rgbOf('#ee5a2d'));
      canvas.disc(size * 0.885, size * 0.15, size * 0.034, dark);
      canvas.rect(size * 0.855, size * 0.2, size * 0.032, size * 0.032, dark);
      canvas.rect(size * 0.935, size * 0.115, size * 0.022, size * 0.022, dark);
      for (let i = 0; i < 4; i++)
        canvas.rect(size * (0.04 + i * 0.052), size * (0.88 - i * 0.052), size * 0.05, size * 0.05, dark);
      break;
    }
    case 'ember':
      blocks((x, y) => {
        const t = Math.max(
          0,
          Math.min(1, (x * 0.5 + y * 0.85) / (size * 1.1) - 0.12 + 0.1 * Math.sin(((x - y) / size) * 3)),
        );
        return tint(along(EMBER, t), hs(x / px, y / px, 3), WHITE, BLACK, 0.2);
      });
      break;
    case 'halftone': {
      const q = px * 2;
      const light = rgbOf('#6b707d');
      const dark = rgbOf('#454956');
      canvas.rect(0, 0, size, size, rgbOf('#eef0f3'));
      for (let y = 0; y < size; y += q) {
        for (let x = 0; x < size; x += q) {
          const X = x / size;
          const Y = y / size;
          let density =
            0.2 +
            0.55 * Math.exp(-(((X - 0.66) / 0.13) ** 2)) * (0.5 + 0.6 * Y) +
            0.4 * Math.exp(-(((X - 0.3) / 0.12) ** 2)) * Y +
            0.3 * Y;
          density += 0.15 * Math.sin(Y * 9 + X * 3);
          if (((X - 0.14) / 0.1) ** 2 + ((Y - 0.22) / 0.2) ** 2 < 1) density = 0;
          if (density > bayer((x / q) | 0, (y / q) | 0) / 16) canvas.rect(x, y, q, q, density > 0.7 ? dark : light);
        }
      }
      break;
    }
    case 'code': {
      canvas.rect(0, 0, size, size, rgbOf('#131318'));
      const cw = 4 * u * 1.7;
      const ch = 6 * u * 1.7;
      for (let cy = 0; cy < size; cy += ch) {
        for (let cx = 0; cx < size; cx += cw) {
          const n = hs((cx / cw) | 0, (cy / ch) | 0, 11);
          if (n < 0.55) continue;
          const char = GLYPH_KEYS[Math.floor(hs((cx / cw) | 0, (cy / ch) | 0, 12) * GLYPH_KEYS.length)] as string;
          glyph(canvas, cx, cy, char, rgbOf(n > 0.9 ? '#4a4a32' : n > 0.78 ? '#3a3a44' : '#2b2b34'), u * 0.85);
        }
      }
      break;
    }
  }
  const sy = size * 0.86;
  for (let y = sy - size * 0.05; shadow && y < sy + size * 0.05; y += px * 2) {
    for (let x = 0; x < size; x += px * 2) {
      const d = ((x - size / 2) / (size * 0.25)) ** 2 + ((y - sy) / (size * 0.04)) ** 2;
      if (d < 1 && (1 - d) * 10 > bayer((x / (px * 2)) | 0, (y / (px * 2)) | 0))
        canvas.rect(x, y, px * 2, px * 2, pal.shadow);
    }
  }
  backgrounds.set(`${key}:${size}:${shadow}`, canvas.data);
  return canvas.data;
};

/** A canvas linear gradient's value at t, stops clamped to [0, 1] and a later stop at the same offset winning. */
const gradientAt = (stops: readonly (readonly [number, number])[], t: number) => {
  const first = stops[0] as readonly [number, number];
  if (t <= first[0]) return first[1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [o0, a0] = stops[i] as readonly [number, number];
    const [o1, a1] = stops[i + 1] as readonly [number, number];
    if (t >= o0 && t < o1) return a0 + ((a1 - a0) * (t - o0)) / (o1 - o0);
  }
  return (stops[stops.length - 1] as readonly [number, number])[1];
};

const overlay = (canvas: Canvas, t: number, key: ArchetypeKey) => {
  const pal = PALETTES[key];
  const size = canvas.size;
  const u = size / 128;
  if (pal.sheen) {
    const s = ((t * 0.225) % 1.8) - 0.3;
    const at = (o: number) => Math.max(0, Math.min(1, o));
    const stops = [
      [at(s - 0.16), 0],
      [at(s), 0.34],
      [at(s + 0.16), 0],
    ] as const;
    canvas.lighten((x, y) => gradientAt(stops, (x + y) / (2 * size)));
  }
  if (pal.glitter) {
    for (let i = 0; i < 30; i++) {
      const x = Math.floor((hs(i, 5, 1) * size) / 2) * 2;
      const y = Math.floor((hs(i, 6, 1) * size * 0.85) / 2) * 2;
      if (hs(i, 7, Math.floor(t * 3) % 24) <= 0.7) continue;
      const colour = i % 3 ? WHITE : rgbOf('#bfe8ff');
      canvas.rect(x, y, 2 * u, 2 * u, colour);
      if (i % 4 === 0) {
        canvas.rect(x - 2 * u, y, 6 * u, u, colour);
        canvas.rect(x, y - 2 * u, u, 6 * u, colour);
      }
    }
  }
  if (pal.background === 'code') {
    const cw = 4 * u * 1.7;
    const ch = 6 * u * 1.7;
    for (let i = 0; i < 14; i++) {
      const cx = Math.floor((hs(i, 21, 1) * size) / cw) * cw;
      const cy = Math.floor((hs(i, 22, 1) * size * 0.85) / ch) * ch;
      if (hs(i, 23, Math.floor(t * 2) % 16) <= 0.55) continue;
      glyph(
        canvas,
        cx,
        cy,
        GLYPH_KEYS[Math.floor(hs(i, 24, 1) * GLYPH_KEYS.length)] as string,
        rgbOf('#d9d6a8'),
        u * 0.85,
      );
    }
  }
  for (let i = 0; i < 5; i++) {
    const sx = Math.floor(hs(i, 1, 9) * size);
    const sy = Math.floor((hs(i, 2, 9) * size * 0.8 + t * 13.6 * u) % (size * 0.85));
    if (hs(i, 3, Math.floor(t * 2) % 16) > 0.35) canvas.rect(sx, sy, 2 * u, 2 * u, pal.specks[i % 2] as Rgb);
  }
};

const bodyOf = (pal: Palette, g: number, u: number, v: number, t: number): Rgb => {
  const k = Math.max(0, Math.min(1, g));
  if (pal.diag) {
    const c = ramp(pal.diag, (u * 0.75 + v * 0.65) / 1.4 + Math.sin((t * Math.PI) / 4) * 0.08);
    const dark = mix(c, rgbOf('#12081f'), 0.45);
    const light = mix(c, WHITE, 0.8);
    return k < 0.55 ? mix(dark, c, k / 0.55) : mix(c, light, (k - 0.55) / 0.45);
  }
  const [s0, s1, s2] = pal.stops as readonly [Rgb, Rgb, Rgb];
  return k < 0.6 ? mix(s0, s1, k / 0.6) : mix(s1, s2, (k - 0.6) / 0.4);
};

const rimOf = (pal: Palette, a: number): Rgb => {
  const d = Math.abs(((a + (3 * Math.PI) / 4 + Math.PI * 3) % TAU) - Math.PI) / Math.PI;
  const k = 1 - d;
  const [r0, r1, r2] = pal.rim as readonly [Rgb, Rgb, Rgb];
  return k < 0.5 ? mix(r0, r1, k / 0.5) : mix(r1, r2, (k - 0.5) / 0.5);
};

/** One lit cell of an emblem, its front face: grid position, how far it has grown in, and its colour. */
export interface EmblemCell {
  x: number;
  y: number;
  grown: number;
  colour: Rgb;
}

const buildStart = (x: number, y: number) => (y / S) * 0.55 + hs(x, y, 5) * 0.12;

/** The emblem's cells at time t, coloured as the kit colours them. With `build` (0 to 1.02) they grow in, top first. */
export const emblemCells = (key: ArchetypeKey, t: number, build?: number): EmblemCell[] => {
  const pal = PALETTES[key];
  const grid = gridOf(key, t);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= S || y >= S
      ? -1
      : build !== undefined && build - buildStart(x, y) <= 0
        ? -1
        : ((grid[y] as number[])[x] as number);
  const sweep = ((t * 0.225) % 1.8) - 0.3;
  const centre = (S - 1) / 2;
  const cells: EmblemCell[] = [];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const tone = at(x, y);
      if (tone < 0) continue;
      let grown = 1;
      if (build !== undefined) {
        const p = Math.min(1, (build - buildStart(x, y)) / 0.22);
        const q = p - 1;
        grown = p >= 1 ? 1 : Math.max(0.06, 1 + 2.2 * q * q * q + 1.2 * q * q);
      }
      const edge = at(x - 1, y) < 0 || at(x + 1, y) < 0 || at(x, y - 1) < 0 || at(x, y + 1) < 0;
      const u = x / S;
      const v = y / S;
      let g = 0.12 + 0.88 * v ** 1.5 + (tone === 2 ? 0.32 : tone === 0 ? -0.14 : 0);
      g += Math.exp(-((u + v * 0.6 - sweep) ** 2) / 0.012) * 0.35;
      if (pal.chrome) g += 0.16 * Math.sin(v * 17 + u * 5);
      g = Math.min(1, Math.max(0, g));
      g = Math.floor(g * 5 + bayer(x, y) / 16) / 5;
      let colour = tone === 3 ? WHITE : bodyOf(pal, g, u, v, t);
      if (edge && tone !== 3) colour = mix(rimOf(pal, Math.atan2(y - centre, x - centre)), WHITE, v ** 2 * 0.45);
      cells.push({ x, y, grown, colour });
    }
  }
  return cells;
};

const facesOn = (canvas: Canvas, key: ArchetypeKey, t: number, build?: number) => {
  const size = canvas.size;
  const unit = size * 0.0285;
  const cx = size / 2;
  const cy = size * 0.46 + Math.sin((t * Math.PI) / 2) * size * 0.012;
  const half = Math.max(0.7, (size / 256) * 0.9) / 2;
  const centre = (S - 1) / 2;
  const cells = emblemCells(key, t, build).sort((a, b) => a.grown - b.grown);
  for (const { x, y, grown, colour } of cells) {
    const h = 0.5 * grown;
    const s = 60 / (60 - (DEPTH / 2) * grown);
    const x0 = cx + (x - centre - h) * s * unit - half;
    const y0 = cy + (y - centre - h) * s * unit - half;
    const side = 2 * h * s * unit + 2 * half;
    canvas.rect(x0, y0, side, side, colour);
  }
};

/** The archetype's art at time t, square, `size` a multiple of 128 so the background grain stays on whole pixels. */
export const emblemArt = (key: ArchetypeKey, size: number, t: number, build?: number): Raster => {
  const canvas = new Canvas(size, backgroundOf(size, key));
  overlay(canvas, t, key);
  facesOn(canvas, key, t, build);
  return { width: size, height: size, data: canvas.data };
};

/** A background with neither an emblem nor its shadow: the art panel of a card whose year reads as no archetype. */
export const emblemGround = (key: ArchetypeKey, size: number): Raster => {
  const canvas = new Canvas(size, backgroundOf(size, key, false));
  return { width: size, height: size, data: canvas.data };
};

const stills = new Map<ArchetypeKey, Raster>();

/** The still the card, the saved image and the link preview all use: t = 1, at 1024. */
export const emblemStill = (key: ArchetypeKey): Raster => {
  const known = stills.get(key);
  if (known) return known;
  const still = emblemArt(key, 1024, 1);
  stills.set(key, still);
  return still;
};

/** The emblem as the relic Your class assembles: 17 by 18, `O` outline, `H` lit, `X` body. */
export const emblemRelic = (key: ArchetypeKey): string[] => {
  const shape = SHAPES[key];
  const rows = 18;
  const cols = 17;
  const fill = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      let inside = 0;
      let core = 0;
      let lit = 0;
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++) {
          const x = ((c + (i + 0.5) / 3) / cols) * S - 0.5;
          const y = ((r + (j + 0.5) / 3) / rows) * S - 0.5;
          const u = ((x - (S - 1) / 2) / ((S - 1) / 2)) * 0.98;
          const v = ((y - (S - 1) / 2) / ((S - 1) / 2)) * 0.98;
          const tone = shape(u, v, 0, Math.round(x), Math.round(y));
          if (tone < 0) continue;
          inside++;
          if (tone === 3) core++;
          else if (tone === 2) lit++;
        }
      }
      return inside >= 2 ? (core >= 2 || lit >= 7 ? 2 : 1) : 0;
    }),
  );
  return fill.map((row, r) =>
    row
      .map((value, c) => {
        if (!value) return '.';
        const edge = !row[c - 1] || !row[c + 1] || !fill[r - 1]?.[c] || !fill[r + 1]?.[c];
        return edge ? 'O' : value === 2 ? 'H' : 'X';
      })
      .join(''),
  );
};
