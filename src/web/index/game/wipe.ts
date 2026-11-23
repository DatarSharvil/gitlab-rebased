// Ported from kit 2026-11-08: the dithered wipe and the level name's spread (game.js 1151-1154, 1239-1244).
import { type CanvasOf, contextOf, curtains, ditherV, makeShimmer } from './kitDither';
import { clamp, eo, FAM, type Hex, mixc, mixLCH, rgba, Vb } from './kitPalette';
import { MK, m4, PT } from './materials';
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
  const blend = mixLCH(col, mid, 0.6);
  const field = ditherV(canvasOf, W, H, [...Array(8).fill(col), blend, mixLCH(blend, horizon, 0.5), horizon], 8, 2);
  contextOf(field).drawImage(makeShimmer(canvasOf, W, H, mixc(col, '#ffffff', 0.35)), 0, 0);
  const light = darkTextReads(contextOf(field).getImageData(0, 0, W, H).data, W, H);
  return { W, H, field, name, ink: light ? Vb[1] : Vb[11], light };
};

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

const hexLuminance = (hex: Hex) =>
  luminance(
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  );

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export const darkTextReads = (pixels: ArrayLike<number>, W: number, H: number) => {
  const dark = hexLuminance(Vb[1]);
  const pale = hexLuminance(Vb[11]);
  let worstDark = Infinity;
  let worstPale = Infinity;
  for (let y = Math.round(H * 0.35); y < Math.round(H * 0.65); y += 2)
    for (let x = Math.round(W * 0.2); x < Math.round(W * 0.8); x += 2) {
      const i = (y * W + x) * 4;
      const behind = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
      worstDark = Math.min(worstDark, contrast(dark, behind));
      worstPale = Math.min(worstPale, contrast(pale, behind));
    }
  return worstDark > worstPale;
};

export const wipeAtmosphere = (t: number) => 1 - eo(t < 0.5 ? t * 2 : (1 - t) * 2);

export const wipeCover = (t: number) => Math.round(eo(t < 0.2 ? t / 0.2 : t > 0.8 ? (1 - t) / 0.2 : 1) * 16);

const SPREAD = { size: 0.011, gap: 12 } as const;

export interface TitleBox {
  top: number;
  bottom: number;
}

const letterHeight = (H: number) => Math.round(H * SPREAD.size);

export const spreadShift = () => -(SPREAD.gap + MK) / 2;

export const ruleY = (H: number, title: TitleBox = { top: H * 0.45, bottom: H * 0.55 }) =>
  Math.round(title.bottom + SPREAD.gap);

export interface Encoded {
  width: number;
  height: number;
  gap: number;
}

export const encodeName = (target: HTMLCanvasElement, name: string, H: number, ink: Hex): Encoded => {
  const shout = name.toUpperCase();
  const h = letterHeight(H);
  const width = Math.ceil(duoW(shout, h));
  target.width = Math.max(1, width);
  target.height = Math.max(1, h);
  const X = contextOf(target);
  X.clearRect(0, 0, target.width, target.height);
  duoDraw(X, shout, 0, 0, h, rgba(ink, 0.85));
  return { width: shout ? width : 0, height: shout ? h : 0, gap: SPREAD.gap };
};

const drawSpread = (X: G2, { W, H, name, ink }: WipeField, t: number, title?: TitleBox) => {
  if (!name) return;
  const u = clamp((t - 0.2) / 0.6);
  const rule = ruleY(H, title);
  const cols = Math.floor((W * 0.5) / PT);
  const x0 = Math.round(W * 0.25);
  for (let i = 0; i < cols; i++)
    if (i < Math.round(eo(u) * cols)) m4(X, x0 + i * PT, rule, rgba(ink, i % 4 ? 0.35 : 0.7));
};

export const drawWipe = (X: G2, surface: WipeSurface, field: WipeField, wipe: Pick<Wipe, 't'>, title?: TitleBox) => {
  const { W, H } = field;
  const level = wipeCover(wipe.t);
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.clearRect(0, 0, W, H);
  if (level >= 16) {
    X.drawImage(field.field, 0, 0);
    drawSpread(X, field, wipe.t, title);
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
