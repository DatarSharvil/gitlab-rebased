// Ported from kit 2026-11-08: the warp to a point and the opening onto Boot (game.js 1402-1412).
import { BLOCK, NIGHT, type Point } from './gateField';
import type { LoaderField } from './gateLoader';
import { contextOf } from './kitDither';
import { clamp, eo, mixc, rgba, TAU } from './kitPalette';
import type { G2 } from './paint';

const CORE = '#fbe7d4';

const eio = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export const drawGather = (X: G2, field: LoaderField, WT: number, to: Point, T: number) => {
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

export const drawOpening = (X: G2, scratch: HTMLCanvasElement, field: LoaderField, WT: number, from: Point) => {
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
