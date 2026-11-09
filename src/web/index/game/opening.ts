// Ported from kit 2026-11-08: the opening onto Boot (game.js 1402-1412).
import { BLOCK, type Cells, NIGHT, type Point } from './gateField';
import { contextOf } from './kitDither';
import { clamp, eo, mixc, rgba, TAU } from './kitPalette';
import type { G2 } from './paint';

const CORE = '#fbe7d4';

export interface OpeningField {
  W: number;
  H: number;
  cells: Cells;
}

export const drawOpening = (X: G2, scratch: HTMLCanvasElement, field: OpeningField, WT: number, from: Point) => {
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
  X.clearRect(0, 0, W, H);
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
