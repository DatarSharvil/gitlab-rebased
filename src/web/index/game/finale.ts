// Ported from kit 2026-11-08: the finale, the last frame gathering to the runner's point (game.js 1320-1328).
import { rng } from '~/shared/seededRandom';
import type { Point } from './gateField';
import type { CanvasOf } from './kitDither';
import { clamp, rgba } from './kitPalette';
import type { G2 } from './paint';

export interface BeamedOut {
  got: number;
  at: Point;
  frame: HTMLCanvasElement | null;
}

export interface Finale {
  snap: HTMLCanvasElement;
  cell: number;
  cols: number;
  rows: number;
  jit: Float32Array;
  p: Point;
  to: Point;
}

const NIGHT = '#050408';
const HOT = '#fbe7d4';
const WHITE = '#f7f7f5';

const eio = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export const finaleOf = (
  canvasOf: CanvasOf,
  from: CanvasImageSource | null,
  W: number,
  H: number,
  p: Point,
  to: Point,
): Finale => {
  const snap = canvasOf(W, H);
  if (from) snap.getContext('2d')?.drawImage(from, 0, 0, W, H);
  const cell = Math.max(6, Math.round(W / 90));
  const cols = Math.ceil(W / cell);
  const rows = Math.ceil(H / cell);
  const r = rng(77);
  const jit = new Float32Array(cols * rows);
  for (let i = 0; i < jit.length; i++) jit[i] = r();
  return { snap, cell, cols, rows, jit, p, to };
};

const hotPoint = (X: G2, x: number, y: number, rr: number, core: number, halo: number) => {
  X.fillStyle = rgba(HOT, core);
  X.fillRect(Math.round(x - rr / 2), Math.round(y - rr / 2), rr, rr);
  X.fillStyle = rgba(WHITE, halo);
  X.fillRect(Math.round(x - rr), Math.round(y - rr), rr * 2, rr * 2);
};

export const drawFinale = (X: G2, F: Finale, t: number, W: number, H: number) => {
  const { cell, cols, rows, jit, p } = F;
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.imageSmoothingEnabled = false;
  X.fillStyle = NIGHT;
  X.fillRect(0, 0, W, H);
  if (t < 1.05) {
    const dk = clamp((t - 0.05) / 0.5);
    X.globalAlpha = 1 - dk;
    X.drawImage(F.snap, 0, 0);
    X.globalAlpha = 1;
    X.fillStyle = rgba(NIGHT, dk);
    X.fillRect(0, 0, W, H);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const g = eio(clamp((t - 0.02 - (jit[y * cols + x] ?? 0) * 0.3) / 0.6));
        if (g <= 0) continue;
        const x0 = x * cell;
        const y0 = y * cell;
        const sz = Math.max(1, cell * (1 - g * 0.85));
        X.globalAlpha = Math.min(1, dk + 0.2);
        X.drawImage(F.snap, x0, y0, cell, cell, x0 + (p.x - x0) * g, y0 + (p.y - y0) * g, sz, sz);
      }
    }
    X.globalAlpha = 1;
    const hot = clamp((t - 0.5) / 0.45);
    hotPoint(X, p.x, p.y, Math.round(cell * (0.6 + hot * 1.6)), hot * 0.95, hot * 0.5);
    return;
  }
  const u = eio(clamp((t - 1.05) / 0.36));
  hotPoint(X, p.x + (F.to.x - p.x) * u, p.y + (F.to.y - p.y) * u, Math.round(cell * 2.2), 1, 0.5);
};
