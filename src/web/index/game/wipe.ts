// Ported from kit 2026-11-08: the dithered wipe and the level name's spread (game.js 1151-1154, 1239-1244).
import { type CanvasOf, contextOf, curtains, ditherV, makeShimmer } from './kitDither';
import { clamp, eo, FAM, type Hex, mixc, mixLCH, rgba, toLCH, Vb } from './kitPalette';
import { m4, PT } from './materials';
import type { G2 } from './paint';
import { duoDraw, duoW } from './pixelType';
import type { Wipe } from './run';

export interface WipeField {
  W: number;
  H: number;
  field: HTMLCanvasElement;
  name: string;
  ink: Hex;
  light: boolean;
}

export interface WipeSurface {
  curtains: HTMLCanvasElement[];
  scratch: HTMLCanvasElement;
}

export const wipeSurface = (canvasOf: CanvasOf, W: number, H: number): WipeSurface => ({
  curtains: curtains(canvasOf),
  scratch: canvasOf(W, H),
});

export const wipeField = (canvasOf: CanvasOf, W: number, H: number, kitId: number | null, name: string): WipeField => {
  const family = kitId === null ? undefined : FAM[kitId];
  const col = family?.card ?? Vb[0];
  const mid = family?.sky?.[Math.floor(family.sky.length / 2)] ?? family?.horizon ?? col;
  const horizon = family?.horizon ?? col;
  const field = ditherV(canvasOf, W, H, [col, mixLCH(col, mid, 0.6), horizon], 8, 2);
  contextOf(field).drawImage(makeShimmer(canvasOf, W, H, mixc(horizon, '#ffffff', 0.35)), 0, 0);
  const light = toLCH(horizon)[0] > 0.6;
  return { W, H, field, name, ink: light ? Vb[1] : Vb[11], light };
};

export const wipeAtmosphere = (t: number) => 1 - eo(t < 0.5 ? t * 2 : (1 - t) * 2);

export const wipeCover = (t: number) => Math.round(eo(t < 0.2 ? t / 0.2 : t > 0.8 ? (1 - t) / 0.2 : 1) * 16);

const drawSpread = (X: G2, { W, H, name, ink }: WipeField, t: number) => {
  if (!name) return;
  const shout = name.toUpperCase();
  const u = clamp((t - 0.2) / 0.6);
  const h = Math.round(H * 0.05);
  const x = Math.round((W - duoW(shout, h)) / 2);
  const y = Math.round(H * 0.56);
  duoDraw(X, shout, x, y, h, rgba(ink, 0.85), 0.14, Math.ceil(eo(Math.min(1, u * 2.2)) * shout.length));
  const cols = Math.floor((W * 0.5) / PT);
  const x0 = Math.round(W * 0.25);
  for (let i = 0; i < cols; i++)
    if (i < Math.round(eo(u) * cols)) m4(X, x0 + i * PT, y + h + 10, rgba(ink, i % 4 ? 0.35 : 0.7));
};

export const drawWipe = (X: G2, surface: WipeSurface, field: WipeField, wipe: Pick<Wipe, 't'>) => {
  const { W, H } = field;
  const level = wipeCover(wipe.t);
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.clearRect(0, 0, W, H);
  if (level >= 16) {
    X.drawImage(field.field, 0, 0);
    drawSpread(X, field, wipe.t);
    return;
  }
  const curtain = surface.curtains[level];
  if (level <= 0 || !curtain) return;
  const pattern = X.createPattern(curtain, 'repeat');
  if (!pattern) return;
  const MX = contextOf(surface.scratch);
  MX.globalCompositeOperation = 'source-over';
  MX.clearRect(0, 0, W, H);
  MX.fillStyle = pattern;
  MX.fillRect(0, 0, W, H);
  MX.globalCompositeOperation = 'source-in';
  MX.drawImage(field.field, 0, 0);
  MX.globalCompositeOperation = 'source-over';
  X.drawImage(surface.scratch, 0, 0);
};
