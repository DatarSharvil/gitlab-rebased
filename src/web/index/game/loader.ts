// Ported from kit 2026-11-08: the gate field, the loader and the warp to a point (game.js 1333-1412).
import { rng } from '~/shared/seededRandom';
import { hexRGB } from '../../components/hex';
import { bay, type CanvasOf, contextOf, ditherV, fbm, makeShimmer } from './kitDither';
import { clamp, eo, type Hex, mixc, mixLCH, rgba, TAU } from './kitPalette';
import { MK, m4, PT } from './materials';
import type { G2 } from './paint';

export interface Point {
  x: number;
  y: number;
}

export interface Cells {
  cell: number;
  cols: number;
  rows: number;
  th0: Float32Array;
  jit: Float32Array;
  lc: Hex[];
  rc: Hex[];
}

export interface GateField {
  W: number;
  H: number;
  base: HTMLCanvasElement;
  shimmer: HTMLCanvasElement;
  far: HTMLCanvasElement;
  farCell: number;
  heat: { n: Float32Array; rgb: Uint8ClampedArray; image: ImageData; canvas: HTMLCanvasElement };
  whiteShimmer: HTMLCanvasElement;
  cells: Cells;
  frames: number;
  heatU: number;
}

export interface LoaderMoment {
  t: number;
  u: number;
  T: number;
  still: boolean;
}

const GBASE = '#18171d';
export const GR = 1.6;
const NIGHT = '#0f0e13';
const CORE = '#fbe7d4';
const BLOCK = '#6f6b78';
const BASE_RAMP = ['#141318', '#1a191f', '#211f27', '#24222a', '#1c1b21'];
export const GSTOPS: Record<'cool' | 'warm', [number, Hex][]> = {
  cool: [
    [-1.6, GBASE],
    [-1.05, '#1c1520'],
    [-0.7, '#2a1828'],
    [-0.5, '#4a2340'],
    [-0.34, '#9a4a7a'],
    [-0.2, '#c97aa8'],
    [-0.08, '#e8c4dc'],
    [0, '#efe2f0'],
    [0.1, '#b9b6ec'],
    [0.24, '#7f84d6'],
    [0.36, '#4f3f9a'],
    [0.48, '#b5413c'],
    [0.58, '#e07428'],
    [0.66, '#e8a33e'],
    [0.76, '#a85a26'],
    [0.88, '#4a2418'],
    [1.05, '#24191a'],
    [1.6, GBASE],
  ],
  warm: [
    [-1.6, GBASE],
    [-1.05, '#1d1619'],
    [-0.7, '#2b1a1f'],
    [-0.5, '#4a2230'],
    [-0.34, '#a85a5a'],
    [-0.2, '#e09a7c'],
    [-0.08, '#f6d2b4'],
    [0, '#fbe7d4'],
    [0.1, '#f0c48c'],
    [0.24, '#d98a46'],
    [0.36, '#a0482a'],
    [0.5, '#6a2430'],
    [0.66, '#3a1a24'],
    [0.85, '#2a1a1e'],
    [1.05, '#201a1d'],
    [1.6, GBASE],
  ],
};
const GHEAT: [number, Hex][] = [
  [0, '#6670d6'],
  [0.3, '#8488dc'],
  [0.5, '#ac8cd2'],
  [0.64, '#cf74a4'],
  [0.8, '#e07a3c'],
  [1, '#f2b452'],
];

const eio = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const along = (stops: readonly [number, Hex][], s: number) => {
  let j = 0;
  while (j < stops.length - 2 && s > (stops[j + 1]?.[0] ?? 0)) j++;
  const [a0, c0] = stops[j] ?? [0, GBASE];
  const [a1, c1] = stops[j + 1] ?? [1, GBASE];
  return mixLCH(c0, c1, clamp((s - a0) / (a1 - a0)));
};

export const gateHeat = (r: number) => along(GHEAT, r);

export const LUT_SIZE = 44;

export const lutOf = (stops: readonly [number, Hex][]) =>
  Array.from({ length: LUT_SIZE }, (_, i) => along(stops, GR * (-1 + (2 * i) / (LUT_SIZE - 1))));

export const angleOf = (W: number, H: number) => (W > H * 1.05 ? -0.806 : -0.38);

export const beamField = (W: number, H: number) => {
  const land = W > H * 1.05;
  const ang = angleOf(W, H);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const nx = -dy;
  const ny = dx;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const span = Math.hypot(W, H) * 0.5;
  const hw0 = Math.min(W, H) * (land ? 0.36 : 0.26);
  return (x: number, y: number) => {
    const px = x - cx;
    const py = y - cy;
    const al = px * dx + py * dy;
    const an = al / span;
    const pp = px * nx + py * ny;
    const hw = hw0 * (1 - 0.42 * an * an) * (0.8 + 0.4 * fbm(al / 140 + 3.1, 0.7));
    const streak = (fbm(al / 220 + 0.4, pp / 9) - 0.5) * hw * 0.55 + (fbm(al / 60, pp / 30 + 5) - 0.5) * hw * 0.25;
    return {
      s: (pp + streak) / hw / (0.72 + 0.5 * fbm(al / 90 + 7, pp / 40)),
      w: clamp(0.38 + an * 0.8 + (fbm(x / 120 + 9, y / 120) - 0.5) * 0.5),
    };
  };
};

const heatOf = (canvasOf: CanvasOf, base: HTMLCanvasElement, W: number, H: number) => {
  const N = W * H;
  const pixels = contextOf(base).getImageData(0, 0, W, H).data;
  const K2 = 12;
  const ang = angleOf(W, H);
  const HDX = Math.cos(ang);
  const HDY = Math.sin(ang);
  const ramp = Array.from({ length: K2 }, (_, i) => hexRGB(gateHeat(i / (K2 - 1))));
  const canvas = canvasOf(W, H);
  const heat = {
    n: new Float32Array(N),
    rgb: new Uint8ClampedArray(N * 3),
    image: contextOf(canvas).createImageData(W, H),
    canvas,
  };
  const half = Math.hypot(W, H) * 0.5;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const ex = Math.min(x, W - x);
      const ey = Math.min(y, H - y);
      const edge = 0.07 * (1 - clamp(Math.min(ex, ey) / (Math.min(W, H) * 0.3)));
      const dc = Math.hypot(x - W * 0.5, y - H * 0.47) / (Math.min(W, H) * 0.5);
      const well = 0.34 * (1 - clamp(dc / 1.15)) ** 1.6;
      const wx = (fbm(x / 120 + 21, y / 120 + 9) - 0.5) * 70;
      const wy = (fbm(x / 120 + 3, y / 120 + 17) - 0.5) * 70;
      const n1 = 0.3 * fbm((x + wx) / 160 + 0.3, (y + wy) / 90) + 0.7 * fbm((x + wx) / 340 + 5.5, (y + wy) / 190 + 3.1);
      heat.n[i] = clamp((0.76 - n1 - edge - well) * 1.6);
      const al = ((x - W * 0.5) * HDX + (y - H * 0.5) * HDY) / half;
      const rr = clamp(
        Math.hypot(x - W * 0.5, y - H * 0.5) / half + al * 0.2 + (fbm(x / 150 + 11, y / 150 + 4) - 0.5) * 0.22,
      );
      const v = rr * (K2 - 1);
      const lo = Math.floor(v);
      const c0 = ramp[Math.min(K2 - 1, lo + (v - lo > bay(x, y) ? 1 : 0))] ?? [0, 0, 0];
      const lf = clamp((rr - 0.55) / 0.45) * 0.55 * 4;
      const lift = (Math.floor(lf) + (lf - Math.floor(lf) > bay(x + 2, y + 1) ? 1 : 0)) / 4;
      const c = [c0[0] + (253 - c0[0]) * lift, c0[1] + (236 - c0[1]) * lift, c0[2] + (222 - c0[2]) * lift];
      const ln = clamp(((pixels[i * 4] ?? 0) + (pixels[i * 4 + 1] ?? 0) + (pixels[i * 4 + 2] ?? 0)) / 3 / 18 - 19 / 18);
      const rf = (0.26 + 1.3 * rr ** 1.4) * 6;
      const rq = (Math.floor(rf) + (rf - Math.floor(rf) > bay(x + 1, y + 3) ? 1 : 0)) / 6;
      const g = (0.22 + ln * 0.95) * rq;
      heat.rgb[i * 3] = (c[0] ?? 0) * g;
      heat.rgb[i * 3 + 1] = (c[1] ?? 0) * g;
      heat.rgb[i * 3 + 2] = (c[2] ?? 0) * g;
    }
  return heat;
};

const farOf = (canvasOf: CanvasOf, W: number, H: number) => {
  const c2 = Math.max(3, Math.round(W / 180));
  const far = canvasOf(W + c2 * 8, H);
  const gf = contextOf(far);
  const fc = Math.ceil(far.width / c2);
  const fr = Math.ceil(H / c2);
  for (let y = 0; y < fr; y++)
    for (let x = 0; x < fc; x++) {
      const n = fbm((x * c2) / 110 + 7.7, (y * c2) / 70 + 2.2);
      if (n > 0.52) continue;
      gf.fillStyle = rgba('#8a8794', (0.52 - n) * 1.1);
      gf.fillRect(x * c2 + 1, y * c2 + 1, c2 - 2, c2 - 2);
    }
  return { far, c2 };
};

export const cellsOf = (W: number, H: number): Cells => {
  const field = beamField(W, H);
  const cool = lutOf(GSTOPS.cool);
  const warm = lutOf(GSTOPS.warm);
  const cell = Math.max(6, Math.round(W / 90));
  const cols = Math.ceil(W / cell);
  const rows = Math.ceil(H / cell);
  const random = rng(21);
  const cells: Cells = {
    cell,
    cols,
    rows,
    th0: new Float32Array(cols * rows),
    jit: new Float32Array(cols * rows),
    lc: [],
    rc: [],
  };
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const px = Math.min(W - 1, (x * cell + cell / 2) | 0);
      const py = Math.min(H - 1, (y * cell + cell / 2) | 0);
      const { s, w } = field(px, py);
      const a = Math.abs(s);
      const n = fbm((x * cell) / 160 + 0.3, (y * cell) / 90);
      const k = Math.round((((Math.sign(s) * Math.max(0, a - 0.14)) / GR + 1) / 2) * (LUT_SIZE - 1));
      cells.th0[i] = clamp((0.72 - n) * 1.6);
      cells.jit[i] = random();
      const cc = (w > 0.5 ? warm : cool)[Math.max(0, Math.min(LUT_SIZE - 1, k))] ?? GBASE;
      const bm = clamp((1.15 - a) / 0.55) * 0.8;
      const rr = clamp(
        Math.hypot(px - W * 0.5, py - H * 0.5) / (Math.hypot(W, H) * 0.5) +
          (fbm(px / 150 + 11, py / 150 + 4) - 0.5) * 0.28,
      );
      const heat = mixc(gateHeat(rr), cc, bm * 0.25);
      cells.lc[i] = mixc('#6f6b78', heat, 0.7 + bm * 0.3);
      cells.rc[i] = mixc('#d8d4e0', mixc(heat, '#f7f7f5', 0.3), 0.6 + bm * 0.4);
    }
  return cells;
};

export const gateField = (canvasOf: CanvasOf, W: number, H: number): GateField => {
  const base = ditherV(canvasOf, W, H, BASE_RAMP, 7, 2);
  const { far, c2 } = farOf(canvasOf, W, H);
  return {
    W,
    H,
    base,
    shimmer: makeShimmer(canvasOf, W + 120, H, '#9a96a3'),
    far,
    farCell: c2,
    heat: heatOf(canvasOf, base, W, H),
    whiteShimmer: makeShimmer(canvasOf, W, H, '#f7f7f5'),
    cells: cellsOf(W, H),
    frames: 0,
    heatU: -1,
  };
};

const paintHeat = (field: GateField, u: number) => {
  const { W, heat } = field;
  const d = heat.image.data;
  const thr = 0.76 - u * 0.4;
  const sat = clamp(u * 1.4);
  for (let i = 0, o = 0, q = 0; i < heat.n.length; i++, o += 4, q += 3) {
    const x = i % W;
    const y = (i - x) / W;
    if ((heat.n[i] ?? 0) + (bay(x, y) - 0.5) * 0.08 < thr) {
      d[o + 3] = 0;
      continue;
    }
    d[o] = heat.rgb[q] ?? 0;
    d[o + 1] = heat.rgb[q + 1] ?? 0;
    d[o + 2] = heat.rgb[q + 2] ?? 0;
    d[o + 3] = Math.round(255 * sat);
  }
  const hg = contextOf(heat.canvas);
  hg.putImageData(heat.image, 0, 0);
  hg.globalCompositeOperation = 'source-atop';
  hg.globalAlpha = 0.5;
  hg.drawImage(field.whiteShimmer, 0, 0);
  hg.globalAlpha = 1;
  hg.globalCompositeOperation = 'source-over';
  field.heatU = u;
};

export const breathing = (field: Pick<GateField, 'cells'>, x: number, y: number, T: number, still: boolean) => {
  const { cells } = field;
  const t = cells.th0[y * cells.cols + x] ?? 0;
  return (t - 0.35) * 0.7 * (still ? 1 : 0.7 + 0.3 * Math.sin(T * 0.8 + (cells.jit[y * cells.cols + x] ?? 0) * 6));
};

export const loaderCentre = (field: Pick<GateField, 'W' | 'H'>): Point => ({ x: field.W / 2, y: field.H * 0.44 });

export const drawLoader = (X: G2, field: GateField, { t: GT, u, T, still }: LoaderMoment) => {
  const { W, H, cells } = field;
  const { cell, cols, rows, jit, rc } = cells;
  const { x: cx, y: cy } = loaderCentre(field);
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.fillStyle = NIGHT;
  X.fillRect(0, 0, W, H);
  const rad = Math.hypot(W, H) * 0.6 * eo(clamp(GT / (still ? 0.4 : 1.6)));
  if (still ? field.heatU !== u : !(field.frames++ & 1) || field.heatU < 0) paintHeat(field, u);
  X.save();
  X.beginPath();
  X.arc(cx, cy, rad, 0, TAU);
  X.clip();
  X.drawImage(field.base, 0, 0);
  X.drawImage(field.heat.canvas, 0, 0);
  const sh = still ? 0 : (T * 3.1) % 120;
  X.globalAlpha = 0.45 + (still ? 0 : 0.1 * Math.sin(T * 0.6));
  X.drawImage(field.shimmer, -sh, 0);
  X.globalAlpha = 1;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if ((cells.th0[y * cols + x] ?? 0) < 0.35) continue;
      const px = x * cell + cell / 2;
      const py = y * cell + cell / 2;
      if (Math.hypot(px - cx, py - cy) > rad) continue;
      X.fillStyle = rgba(BLOCK, breathing(field, x, y, T, still));
      X.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
    }
  X.restore();
  if (GT < (still ? 0.6 : 2.6)) {
    const band = cell * 2.2;
    const fade = 1 - clamp((GT - (still ? 0.3 : 1.4)) / (still ? 0.3 : 1.2));
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const d = Math.abs(Math.hypot(x * cell + cell / 2 - cx, y * cell + cell / 2 - cy) - rad);
        if (d < band && (jit[i] ?? 1) < 0.85) {
          X.fillStyle = rgba(rc[i] ?? BLOCK, (1 - d / band) * 0.9 * fade);
          X.fillRect(x * cell, y * cell, cell - 1, cell - 1);
        }
      }
  }
  const fw = W * 0.46;
  const fh = H * 0.3;
  const FR = '#d8d4e0';
  X.globalAlpha = still ? 1 : clamp((GT - 0.35) / 0.45);
  X.fillStyle = rgba(FR, 0.45);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const fx = cx + (sx * fw) / 2;
    const fy = cy + (sy * fh) / 2;
    X.fillRect(fx - (sx > 0 ? 14 : 0), fy - (sy > 0 ? 1 : 0), 14, 1);
    X.fillRect(fx - (sx > 0 ? 1 : 0), fy - (sy > 0 ? 14 : 0), 1, 14);
  }
  for (let i = 0; i < Math.floor(fw / PT); i += 4)
    m4(X, cx - fw / 2 + i * PT, cy - fh / 2 - 10, rgba(FR, i % 16 === 0 ? 0.6 : 0.18));
  for (let i = 0; i < 4; i++) {
    const a = T * 0.5 + (i * Math.PI) / 2;
    const px = cx + Math.cos(a) * fw * 0.56;
    const py = cy + Math.sin(a) * fh * 0.6;
    X.fillStyle = rgba(FR, 0.5);
    X.fillRect(px - 5, py, 11, 1);
    X.fillRect(px, py - 5, 1, 11);
  }
  const bw = Math.round(fw * 0.6);
  const bx = Math.round(cx - bw / 2);
  const by = Math.round(cy + H * 0.055);
  const fill = Math.round(u * bw);
  const head = Math.round(bw * 0.1);
  X.fillStyle = '#f7f7f5';
  X.fillRect(bx, by, fill, MK);
  for (let x = fill; x < bw; x++) {
    const d = x - fill;
    const den = d < head ? 0.92 - 0.6 * (d / head) : 0.32;
    for (let y = 0; y < MK; y++)
      if (bay(x, y) < den) {
        X.fillStyle = d < head ? '#f7f7f5' : rgba('#f7f7f5', 0.45);
        X.fillRect(bx + x, by + y, 1, 1);
      }
  }
  if (u < 1 && !still && Math.floor(T * 6) % 2) {
    X.fillStyle = '#8a8794';
    X.fillRect(bx + fill - 2, by, 2, MK);
  }
  X.globalAlpha = 1;
};

export const drawGather = (X: G2, field: GateField, WT: number, to: Point, T: number) => {
  const { W, H, cells } = field;
  const { cell, cols, rows, th0, jit, lc } = cells;
  const dk = clamp((WT - 0.1) / 0.55);
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(field.base, 0, 0);
  X.globalAlpha = 0.55 * (1 - dk);
  X.drawImage(field.far, -((T * 1.6) % (field.farCell * 8)), 0);
  X.globalAlpha = 1;
  X.fillStyle = rgba(NIGHT, dk);
  X.fillRect(0, 0, W, H);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const t = th0[i] ?? 0;
      if (t < 0.35) continue;
      const g = eio(clamp((WT - 0.08 - (jit[i] ?? 0) * 0.3) / 0.5));
      const x0 = x * cell + 1;
      const y0 = y * cell + 1;
      const sz = Math.max(1, (cell - 2) * (1 - g * 0.8));
      X.fillStyle = rgba(mixc(lc[i] ?? BLOCK, CORE, g), (0.22 + t * 0.5) * (1 + g * 0.6));
      X.fillRect(x0 + (to.x - x0) * g, y0 + (to.y - y0) * g, sz, sz);
    }
  const hot = clamp((WT - 0.45) / 0.5);
  const r = Math.round(cell * (0.6 + hot * 1.6));
  X.fillStyle = rgba(CORE, hot * 0.95);
  X.fillRect(Math.round(to.x - r / 2), Math.round(to.y - r / 2), r, r);
  X.fillStyle = rgba('#f7f7f5', hot * 0.5);
  X.fillRect(Math.round(to.x - r), Math.round(to.y - r), r * 2, r * 2);
};

export const drawOpening = (X: G2, scratch: HTMLCanvasElement, field: GateField, WT: number, from: Point) => {
  const { W, H, cells } = field;
  const { cell, cols, rows, jit, rc } = cells;
  const rad = Math.hypot(W, H) * 0.78 * eo(clamp(WT / 1.25));
  const MX = contextOf(scratch);
  MX.globalCompositeOperation = 'source-over';
  MX.clearRect(0, 0, W, H);
  MX.fillStyle = NIGHT;
  MX.fillRect(0, 0, W, H);
  MX.globalCompositeOperation = 'destination-out';
  MX.beginPath();
  MX.arc(from.x, from.y, rad, 0, TAU);
  MX.fill();
  MX.globalCompositeOperation = 'source-over';
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(scratch, 0, 0);
  const band = cell * 2.2;
  const fade = 1 - clamp((WT - 0.75) / 0.5);
  const heat = 1 - clamp(WT / 0.35);
  if (fade > 0)
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const d = Math.abs(Math.hypot(x * cell + cell / 2 - from.x, y * cell + cell / 2 - from.y) - rad);
        if (d < band && (jit[i] ?? 1) < 0.85) {
          const c = rc[i] ?? BLOCK;
          X.fillStyle = rgba(heat ? mixc(c, CORE, heat) : c, (1 - d / band) * 0.9 * fade);
          X.fillRect(x * cell, y * cell, cell - 1, cell - 1);
        }
      }
  if (heat > 0) {
    const r = Math.round(cell * 2.2 * (2 - heat));
    X.globalCompositeOperation = 'lighter';
    X.fillStyle = rgba(CORE, heat * 0.9);
    X.fillRect(Math.round(from.x - r / 2), Math.round(from.y - r / 2), r, r);
    X.globalCompositeOperation = 'source-over';
  }
};
