import { rng } from '~/shared/seededRandom';
import { hexRGB } from '../../components/hex';
import { bay, contextOf } from './kitDither';
import { clamp, type Hex, rgba, TAU, Vb } from './kitPalette';
import type { Mote, Paint } from './level';

export const glowSprite = (paint: Paint, r: number, col: Hex): HTMLCanvasElement => {
  const key = `glow${r}${col}`;
  const cached = paint.sprites.get(key);
  if (cached) return cached as HTMLCanvasElement;
  const canvas = paint.canvasOf(r * 2, r * 2);
  const g = contextOf(canvas);
  const image = g.createImageData(r * 2, r * 2);
  const d = image.data;
  const [cr, cg, cb] = hexRGB(col);
  const steps = 5;
  for (let y = 0; y < r * 2; y++)
    for (let x = 0; x < r * 2; x++) {
      const q = Math.hypot(x - r + 0.5, y - r + 0.5) / r;
      if (q >= 1) continue;
      const v = (1 - q) ** 1.7 * steps;
      const lo = Math.floor(v);
      const level = lo + (v - lo > bay(x, y) ? 1 : 0);
      if (!level) continue;
      const o = (y * r * 2 + x) * 4;
      d[o] = cr;
      d[o + 1] = cg;
      d[o + 2] = cb;
      d[o + 3] = Math.round((255 * level) / steps);
    }
  g.putImageData(image, 0, 0);
  paint.sprites.set(key, canvas);
  return canvas;
};

export const glowAt = (paint: Paint, x: number, y: number, r0: number, col: Hex, a: number) => {
  const r = Math.max(2, Math.round(r0));
  const { X } = paint;
  X.globalAlpha = clamp(a);
  X.drawImage(glowSprite(paint, r, col), Math.round(x - r), Math.round(y - r));
  X.globalAlpha = 1;
};

export const soft = (paint: Paint, x: number, y: number, r: number, col: Hex, a: number) => {
  paint.X.save();
  paint.X.globalCompositeOperation = 'lighter';
  glowAt(paint, x, y, r, col, a);
  paint.X.restore();
};

export const puff = (paint: Paint, x: number, y: number, rx: number, ry: number, col: Hex, a: number) => {
  const r = Math.max(2, Math.round(ry));
  const { X } = paint;
  X.globalAlpha = clamp(a);
  X.drawImage(glowSprite(paint, r, col), Math.round(x - rx), Math.round(y - r), Math.max(2, Math.round(rx * 2)), r * 2);
  X.globalAlpha = 1;
};

export const mist = (
  paint: Paint,
  cx: number,
  y: number,
  h: number,
  col: Hex,
  a: number,
  speed: number,
  seed: number,
  par = 1,
) => {
  const { X, W, T } = paint;
  X.save();
  X.globalCompositeOperation = 'source-over';
  const r = rng(seed);
  const span = W * 1.6;
  for (let i = 0; i < 10; i++) {
    const ox = r() * span;
    const rx = W * (0.12 + r() * 0.16);
    const ry = h * (0.5 + r() * 0.6);
    const ph = r() * TAU;
    const drift = T * speed * (0.6 + r() * 0.8) + ox - cx * par;
    const wrap = span + rx * 2;
    const x = (((drift % wrap) + wrap) % wrap) - rx;
    const yy = y + Math.sin(T * 0.25 + ph) * h * 0.15;
    puff(paint, x, yy, rx, ry, col, a * (0.6 + 0.4 * Math.sin(T * 0.3 + ph)));
  }
  X.restore();
};

export const beam = (paint: Paint, x: number, y0: number, y1: number, w: number, col: Hex, a: number) => {
  const { X } = paint;
  X.save();
  X.globalCompositeOperation = 'lighter';
  X.fillStyle = rgba(col, a * 0.45);
  X.fillRect(Math.round(x - w), Math.round(y0), Math.max(1, Math.round(w * 2)), Math.round(y1 - y0));
  X.fillStyle = rgba(col, a * 0.6);
  X.fillRect(Math.round(x - w / 2), Math.round(y0), Math.max(1, Math.round(w)), Math.round(y1 - y0));
  X.fillStyle = rgba(col, a);
  X.fillRect(Math.round(x), Math.round(y0), 1, Math.round(y1 - y0));
  X.restore();
};

export const shade = (paint: Paint, x: number, y: number, w: number, h: number, col: Hex, a: number, dir: string) => {
  const { X } = paint;
  X.save();
  X.globalCompositeOperation = 'source-over';
  const n = 4;
  for (let k = 0; k < n; k++) {
    X.fillStyle = rgba(col, a * (1 - k / n));
    if (dir === 'down') X.fillRect(Math.round(x), Math.round(y + (h * k) / n), Math.round(w), Math.ceil(h / n));
    else X.fillRect(Math.round(x + (w * k) / n), Math.round(y), Math.ceil(w / n), Math.round(h));
  }
  X.restore();
};

export interface Star {
  x: number;
  y: number;
  p: number;
}

export const stars = (paint: Paint, field: readonly Star[], cy: number) => {
  const { X, T } = paint;
  const o = -cy * 0.1;
  for (const s of field) {
    X.fillStyle = rgba(Vb[11], 0.2 + 0.3 * Math.sin(T * 1.3 + s.p));
    X.fillRect(s.x, Math.round(s.y + o), 1, 1);
  }
};

export const drawGlitch = (paint: Paint, source: CanvasImageSource, frames: number) => {
  if (frames <= 0) return;
  const { X, W, H, T } = paint;
  const r = rng(Math.floor(T * 60));
  for (let k = 0; k < 5; k++) {
    const y = Math.floor(r() * H);
    const h = 2 + Math.floor(r() * 8);
    const dx = Math.round((r() - 0.5) * 16);
    X.drawImage(source, 0, y, W, h, dx, y, W, h);
  }
};

/** A mote fades in and out over its life and twinkles on its own phase. */
export const moteAlpha = (m: Mote, T: number) =>
  Math.sin((m.life / m.ttl) * Math.PI) * (0.45 + 0.4 * Math.sin(T * 4 + m.p));

export const drawMotes = (paint: Paint, motes: readonly Mote[], cx: number, cy: number) => {
  const { X, W, H, T } = paint;
  for (const m of motes) {
    const sx = Math.round(m.x - cx);
    const sy = Math.round(m.y - cy);
    if (sx < 0 || sx > W || sy < 0 || sy > H) continue;
    X.fillStyle = rgba(m.c, moteAlpha(m, T));
    X.fillRect(sx, sy, 1, 1);
  }
};

export const keyWash = (canvas: HTMLCanvasElement | undefined, col: Hex, amount: number) => {
  if (!canvas) return;
  const g = contextOf(canvas);
  const image = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  const [r, gr, b] = hexRGB(col);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    d[i] = (d[i] ?? 0) + (r - (d[i] ?? 0)) * amount;
    d[i + 1] = (d[i + 1] ?? 0) + (gr - (d[i + 1] ?? 0)) * amount;
    d[i + 2] = (d[i + 2] ?? 0) + (b - (d[i + 2] ?? 0)) * amount;
  }
  g.putImageData(image, 0, 0);
};

export const dpat = (paint: Paint, col: Hex, lv: number): CanvasPattern | null => {
  const key = `dpat${col}${lv}`;
  const cached = paint.sprites.get(key);
  if (cached) return cached as CanvasPattern;
  const canvas = paint.canvasOf(4, 4);
  const g = contextOf(canvas);
  g.fillStyle = col;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (bay(x, y) < lv) g.fillRect(x, y, 1, 1);
  const pattern = paint.X.createPattern(canvas, 'repeat');
  if (pattern) paint.sprites.set(key, pattern);
  return pattern;
};

export const rays = (
  paint: Paint,
  x: number,
  y: number,
  len: number,
  col: Hex,
  a: number,
  n: number,
  spread: number,
  rot: number,
) => {
  const { X, T } = paint;
  const pattern = dpat(paint, col, 0.14);
  if (!pattern) return;
  X.save();
  X.globalCompositeOperation = 'lighter';
  X.globalAlpha = clamp(a * 1.8);
  for (let i = 0; i < n; i++) {
    const ang = rot + (i / (n - 1) - 0.5) * spread;
    const w = 0.025 + 0.03 * Math.sin(T * 0.3 + i * 1.7);
    X.save();
    X.translate(Math.round(x), Math.round(y));
    X.rotate(ang);
    X.fillStyle = pattern;
    X.beginPath();
    X.moveTo(0, 0);
    X.lineTo(len, -Math.tan(w) * len);
    X.lineTo(len, Math.tan(w) * len);
    X.closePath();
    X.fill();
    X.restore();
  }
  X.restore();
};
