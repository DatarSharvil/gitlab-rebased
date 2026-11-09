// Ported from kit 2026-11-08: the loader's field, its heat and its frame (game.js 1353-1393).
import { hexRGB } from '../../components/hex';
import { angleOf, BLOCK, breathing, type Cells, cellsOf, gateHeat, NIGHT, type Point } from './gateField';
import { bay, type CanvasOf, contextOf, ditherV, fbm, makeShimmer } from './kitDither';
import { clamp, eo, rgba, TAU } from './kitPalette';
import { MK, m4, PT } from './materials';
import type { G2 } from './paint';

export interface LoaderField {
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

const BASE_RAMP = ['#141318', '#1a191f', '#211f27', '#24222a', '#1c1b21'];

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

export const loaderField = (canvasOf: CanvasOf, W: number, H: number): LoaderField => {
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

const paintHeat = (field: LoaderField, u: number) => {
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

export const loaderCentre = (field: Pick<LoaderField, 'W' | 'H'>): Point => ({ x: field.W / 2, y: field.H * 0.44 });

export const drawLoader = (X: G2, field: LoaderField, { t: GT, u, T, still }: LoaderMoment) => {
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
