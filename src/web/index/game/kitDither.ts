import { rng } from '~/shared/seededRandom';
import { hexRGB } from '../../components/hex';
import { type Hex, mixc, mixLCH } from './kitPalette';

export type CanvasOf = (width: number, height: number) => HTMLCanvasElement;

export const contextOf = (canvas: HTMLCanvasElement) => canvas.getContext('2d') as CanvasRenderingContext2D;

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

export const bayerRank = (x: number, y: number): number => B4[(y & 3) * 4 + (x & 3)] ?? 0;

export const bay = (x: number, y: number) => (bayerRank(x, y) + 0.5) / 16;

export const B8: readonly (readonly number[])[] = Array.from({ length: 8 }, (_, y) =>
  Array.from({ length: 8 }, (_, x) => {
    const a = B4[(y & 3) * 4 + (x & 3)] ?? 0;
    const b = B4[((y >> 2) & 1) * 4 + ((x >> 2) & 1)] ?? 0;
    return (a * 4 + b) / 64;
  }),
);

export const curtains = (canvasOf: CanvasOf): HTMLCanvasElement[] =>
  Array.from({ length: 17 }, (_, level) => {
    const canvas = canvasOf(8, 8);
    const g = contextOf(canvas);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++)
        if ((B8[y]?.[x] ?? 1) < level / 16) {
          g.fillStyle = '#000';
          g.fillRect(x, y, 1, 1);
        }
    return canvas;
  });

export const ditherV = (
  canvasOf: CanvasOf,
  w: number,
  h: number,
  stops: readonly Hex[],
  steps: number,
  cs = 1,
): HTMLCanvasElement => {
  const canvas = canvasOf(w, h);
  const g = contextOf(canvas);
  const image = g.createImageData(w, h);
  const d = image.data;
  const sample = (t: number) => {
    const q = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(q));
    return (cs > 1 ? mixLCH : mixc)(stops[i] ?? '#000000', stops[i + 1] ?? '#000000', q - i);
  };
  const cols = Array.from({ length: steps }, (_, i) => hexRGB(sample(i / (steps - 1))));
  for (let y = 0; y < h; y++) {
    const v = (y / (h - 1 || 1)) * (steps - 1);
    const lo = Math.floor(v);
    const fr = v - lo;
    for (let x = 0; x < w; x++) {
      const ci = Math.min(steps - 1, lo + (fr > bay(Math.floor(x / cs), Math.floor(y / cs)) ? 1 : 0));
      const o = (y * w + x) * 4;
      const col = cols[ci] ?? [0, 0, 0];
      d[o] = col[0];
      d[o + 1] = col[1];
      d[o + 2] = col[2];
      d[o + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
};

const hs2 = (a: number, b: number, c: number) => rng(((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) >>> 0)();

const n2 = (x: number, y: number) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hs2(xi, yi, 77);
  const b = hs2(xi + 1, yi, 77);
  const c = hs2(xi, yi + 1, 77);
  const d = hs2(xi + 1, yi + 1, 77);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

export const fbm = (x: number, y: number) => {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;
  for (let octave = 0; octave < 3; octave++) {
    sum += amplitude * n2(x * frequency, y * frequency);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return sum / norm;
};

const SHIMMER_ALPHA = [0, 0.1, 0.18, 0.28, 0.36] as const;

export const makeShimmer = (canvasOf: CanvasOf, w: number, h: number, col: Hex): HTMLCanvasElement => {
  const canvas = canvasOf(w, h);
  const g = contextOf(canvas);
  const [r, gr, b] = hexRGB(col);
  for (let y = 0; y < h; y += 3)
    for (let x = 0; x < w; x += 3) {
      const level = Math.floor((fbm(x / 180, y / 56) - 0.38) * 9);
      if (level <= 0) continue;
      g.fillStyle = `rgba(${r},${gr},${b},${SHIMMER_ALPHA[Math.min(4, level)]})`;
      g.fillRect(x, y, 2, 2);
    }
  return canvas;
};
