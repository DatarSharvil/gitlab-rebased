// Ported from kit 2026-11-08: the field the gate, the loader and the opening share (game.js 1336-1370).
import { rng } from '~/shared/seededRandom';
import { fbm } from './kitDither';
import { clamp, type Hex, mixc, mixLCH } from './kitPalette';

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

const GBASE = '#18171d';
export const GR = 1.6;
export const NIGHT = '#0f0e13';
export const BLOCK = '#6f6b78';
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

export const breathing = (field: { cells: Cells }, x: number, y: number, T: number, still: boolean) => {
  const { cells } = field;
  const t = cells.th0[y * cells.cols + x] ?? 0;
  return (t - 0.35) * 0.7 * (still ? 1 : 0.7 + 0.3 * Math.sin(T * 0.8 + (cells.jit[y * cells.cols + x] ?? 0) * 6));
};
