import { rng } from '../stageLayouts';
import { keyWash, type Star } from './atmosphere';
import { monuments, treeSil, vineL } from './foliage';
import { bay, type CanvasOf, contextOf, ditherV, makeShimmer } from './kitDither';
import { AMB, B, clamp, FAM, type Foliage, type Hex, MOSS, mixc, mixLCH, rgba, TAU, TERR, Vb } from './kitPalette';
import type { Built, Paint } from './level';
import { concrete, masonry, PLATE, plating, slab } from './materials';
import { type G2, rect, wrapX } from './paint';

export interface Room {
  kitId: number;
  LW: number;
  PY: number;
  H: number;
}

export const interior = (
  canvasOf: CanvasOf,
  { kitId, LW, PY, H }: Room,
  g: G2,
  seed: number,
  v: Foliage,
  ceilH: number,
  builder: boolean,
): Pick<Built, 'horizon' | 'wash'> & { skylight?: { x: number; w: number } } => {
  const family = FAM[kitId];
  let skylight: { x: number; w: number } | undefined;
  if (builder) {
    concrete(g, 0, 0, LW, PY, seed);
    const r = rng(seed + 1);
    for (let x = 90; x < LW - 60; x += 180 + Math.floor(r() * 120)) {
      rect(g, x, ceilH, 18, PY - ceilH, Vb[1]);
      rect(g, x, ceilH, 2, PY - ceilH, Vb[3]);
      rect(g, x + 16, ceilH, 2, PY - ceilH, Vb[0]);
    }
    if (family?.sky) {
      const sx = Math.round(LW * 0.3);
      const sw = Math.round(LW * 0.4);
      g.drawImage(ditherV(canvasOf, sw, ceilH - 4, family.sky, 6, 2), sx, 0);
      rect(g, sx - 4, 0, 4, ceilH, Vb[1]);
      rect(g, sx + sw, 0, 4, ceilH, Vb[1]);
      for (let x = sx + 30; x < sx + sw; x += 60) rect(g, x, 0, 3, ceilH - 4, Vb[1]);
      skylight = { x: sx, w: sw };
    }
    for (let x = 40; x < LW; x += 70) {
      rect(g, x, ceilH, 14, 2, Vb[1]);
      rect(g, x + 4, ceilH + 2, 6, 3, Vb[2]);
      rect(g, x + 5, ceilH + 2, 4, 1, AMB.a);
    }
  } else {
    plating(g, 0, 0, LW, PY, seed, PLATE);
    const r = rng(seed + 3);
    for (let x = 120; x < LW - 120; x += 150 + Math.floor(r() * 160)) {
      const w = 28 + Math.floor(r() * 20);
      const h = 60 + Math.floor(r() * 30);
      rect(g, x, PY - h, w, h, Vb[0]);
      rect(g, x, PY - h, w, 2, Vb[3]);
      rect(g, x + 2, PY - h + 6, w - 4, h - 10, Vb[1]);
      rect(g, x + w / 2 - 1, PY - h + 10, 2, h - 18, Vb[0]);
      rect(g, x + 4, PY - 12, w - 8, 2, Vb[3]);
    }
    rect(g, 0, ceilH + 22, LW, 4, Vb[1]);
    rect(g, 0, ceilH + 22, LW, 1, Vb[3]);
    for (let x = 60; x < LW; x += 110) rect(g, x, ceilH + 24, 2, 2, x % 220 ? Vb[8] : B.b300);
    const px = Math.round(LW * 0.62);
    const py = Math.round(PY * 0.5);
    const rr = Math.round(PY * 0.14);
    g.fillStyle = Vb[0];
    g.beginPath();
    g.arc(px, py, rr + 3, 0, TAU);
    g.fill();
    g.fillStyle = Vb[3];
    g.beginPath();
    g.arc(px, py, rr, 0, TAU);
    g.fill();
    g.fillStyle = Vb[0];
    g.beginPath();
    g.arc(px, py, rr - 4, 0, TAU);
    g.fill();
    for (let a = 0; a < TAU; a += TAU / 8)
      rect(g, px + Math.cos(a) * (rr - 1) - 1, py + Math.sin(a) * (rr - 1) - 1, 2, 2, Vb[5]);
    for (let i = 0; i < LW / 120; i++) {
      const x = Math.floor(r() * LW);
      vineL(g, x, ceilH + 3, 8 + Math.floor(r() * 18), seed + 40 + i, v);
    }
  }
  rect(g, 0, ceilH - 6, LW, 6, Vb[2]);
  rect(g, 0, ceilH - 6, LW, 1, Vb[3]);
  rect(g, 0, ceilH, LW, 2, Vb[0]);
  for (let x = 20; x < LW; x += 90) rect(g, x, ceilH - 6, 2, 6, Vb[3]);
  rect(g, 0, PY - 46, LW, 46, mixc(Vb[1], Vb[2], 0.4));
  rect(g, 0, PY - 46, LW, 2, Vb[0]);
  rect(g, 0, PY - 44, LW, 1, Vb[3]);
  const rb = rng(seed + 9);
  for (let x = 0; x < LW; x += 60 + Math.floor(rb() * 50)) {
    rect(g, x, PY - 40, 2, 40, Vb[1]);
    if (rb() < 0.4) rect(g, x + 6, PY - 38, 1, 1, builder ? AMB.a : Vb[8]);
  }
  for (let y = Math.round(PY * 0.45); y < PY; y++) {
    g.fillStyle = rgba(Vb[0], (0.5 * (y - PY * 0.45)) / (PY * 0.55));
    g.fillRect(0, y, LW, 1);
  }
  slab(g, 0, PY, LW, H - PY, 4, builder ? 0.12 : 0, AMB, TERR);
  masonry(g, 0, PY + 4, LW, H - PY - 4, seed + 7, {
    base: Vb[2],
    dark: Vb[1],
    lite: Vb[3],
    moss: builder ? null : MOSS[0],
  });
  rect(g, 0, PY, LW, 1, Vb[7]);
  for (let y = PY + 12; y < H; y++) {
    g.fillStyle = rgba(Vb[0], (0.6 * (y - PY - 12)) / (H - PY - 12));
    g.fillRect(0, y, LW, 1);
  }
  const horizon = family?.horizon ?? (builder ? '#6a4a7e' : '#2c1f66');
  return { horizon, wash: mixc(horizon, Vb[3], 0.3), ...(skylight && { skylight }) };
};

export const intBack = ({ X, W, H }: Paint) => {
  X.fillStyle = Vb[0];
  X.fillRect(0, 0, W, H);
};

export interface Sky {
  sky: HTMLCanvasElement;
  horizon: Hex;
  wash: Hex;
  shimmer: HTMLCanvasElement;
  stars: Star[];
}

export const skyBuild = (canvasOf: CanvasOf, kitId: number, W: number, h: number, fallback: readonly Hex[]): Sky => {
  const family = FAM[kitId];
  const stops = family?.sky ?? fallback;
  const horizon = family?.horizon ?? stops[stops.length - 1] ?? Vb[3];
  const middle = stops[Math.floor(stops.length / 2)] ?? horizon;
  const r = rng(5);
  return {
    sky: ditherV(canvasOf, W, h, stops, 8, 2),
    horizon,
    wash: mixc(family?.wash ?? mixLCH(horizon, middle, 0.55), Vb[3], 0.3),
    shimmer: makeShimmer(canvasOf, Math.round(W * 1.6), h, mixc(horizon, '#ffffff', 0.3)),
    stars: Array.from({ length: Math.round((W * h) / 1500) }, () => ({
      x: Math.floor(r() * W),
      y: Math.floor(r() * h * 0.8),
      p: r() * TAU,
    })),
  };
};

export const drawShimmer = ({ X, W }: Paint, shimmer: HTMLCanvasElement, cx: number, cy: number) => {
  const o = -((cx * 0.05) % (W * 0.6));
  X.drawImage(shimmer, Math.round(o), Math.round(-cy * 0.5));
  if (o + shimmer.width < W) X.drawImage(shimmer, Math.round(o + shimmer.width), Math.round(-cy * 0.5));
};

export interface Far {
  haze: Hex;
  city: HTMLCanvasElement;
  ridges: HTMLCanvasElement[];
  scrub: HTMLCanvasElement;
}

export const farPlanes = (
  canvasOf: CanvasOf,
  { kitId, W, H }: { kitId: number; W: number; H: number },
  seed: number,
  hazeCol: Hex,
  HOR: number,
): Far => {
  const haze = FAM[kitId]?.haze ?? hazeCol;
  const city = canvasOf(W * 2, HOR + 1);
  const cg = contextOf(city);
  const mc = mixc(Vb[2], haze, 0.42);
  monuments(cg, 0, W * 2, HOR + 1, HOR * 0.72, seed, mc, mixc(mc, '#ffffff', 0.16));
  monuments(cg, W * 0.3, W * 2, HOR + 1, HOR * 0.42, seed + 2, mixc(Vb[1], haze, 0.22), mixc(Vb[1], haze, 0.32));
  const ridges = [0, 1].map((i) => {
    const c = canvasOf(W * 2, HOR + 1);
    const g = contextOf(c);
    const rr = rng(seed + 31 + i);
    const col = [mixc(Vb[2], haze, 0.3), mixc(Vb[1], haze, 0.35)][i] ?? haze;
    let h = HOR * 0.2;
    for (let x = 0; x < W * 2; x += 2) {
      h = clamp(h + (rr() - 0.5) * 4, HOR * 0.08, HOR * (0.3 + i * 0.15));
      rect(g, x, HOR - h, 2, h + 1, col);
    }
    return c;
  });
  const scrub = canvasOf(W * 2, Math.round(H * 0.12));
  const sb = contextOf(scrub);
  const rs = rng(seed + 88);
  const fcol = mixc(Vb[1], haze, 0.55);
  for (let x = 0; x < W * 2; x += 10 + Math.floor(rs() * 26))
    treeSil(sb, x, scrub.height, Math.round(scrub.height * (0.5 + rs() * 0.7)), seed + 600 + x, fcol);
  for (let x = 0; x < W * 2; x += 3) {
    const h = 2 + Math.floor(rs() * 5);
    rect(sb, x, scrub.height - h, 2, h, fcol);
  }
  return { haze, city, ridges, scrub };
};

const twice = ({ X }: Paint, c: HTMLCanvasElement, o: number, W: number, y = 0) => {
  X.drawImage(c, Math.round(o), y);
  X.drawImage(c, Math.round(o + W * 2), y);
};

export const drawFar = (paint: Paint, far: Far, cx: number, HOR: number, PY: number, horizon: Hex) => {
  const { X, W } = paint;
  twice(paint, far.city, wrapX(-cx * 0.08, W * 2), W);
  far.ridges.forEach((c, i) => {
    twice(paint, c, wrapX(-cx * (i ? 0.26 : 0.14), W * 2), W);
  });
  X.fillStyle = mixc(Vb[2], horizon, 0.4);
  X.fillRect(0, HOR, W, PY + 8 - HOR);
  X.fillStyle = mixc(Vb[3], horizon, 0.4);
  for (let x = 0; x < W; x += 2) if (bay(x, HOR) < 0.5) X.fillRect(x, HOR, 2, 3);
  twice(paint, far.scrub, wrapX(-cx * 0.45, W * 2), W, HOR + 3);
};

export const washAll = (built: Built) => {
  if (!built.wash) return;
  keyWash(built.mid, built.wash, 0.2);
  keyWash(built.under, built.wash, 0.32);
  keyWash(built.stacks, built.wash, 0.34);
};
