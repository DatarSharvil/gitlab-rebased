import { rng } from '../stageLayouts';
import { keyWash, type Star } from './atmosphere';
import { canopy, grass, monuments, treeSil, vineL } from './foliage';
import { bay, type CanvasOf, contextOf, ditherV, makeShimmer } from './kitDither';
import {
  AMB,
  B,
  clamp,
  DAWN,
  FAM,
  type Foliage,
  type Hex,
  MOSS,
  mixc,
  mixLCH,
  rgba,
  TAU,
  TERR,
  type Trunk,
  Vb,
} from './kitPalette';
import type { Built, Paint } from './level';
import { concrete, jag, masonry, PLATE, plating, rock, slab } from './materials';
import { type G2, rect } from './paint';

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

export const washAll = (built: Built) => {
  if (!built.wash) return;
  keyWash(built.mid, built.wash, 0.2);
  keyWash(built.under, built.wash, 0.32);
  keyWash(built.stacks, built.wash, 0.34);
};

export const wrapX = (x: number, w: number) => (((x % w) + w) % w) - w;

type Disc = [x: number, y: number, r: number];

export interface Sky {
  sky: HTMLCanvasElement;
  horizon: Hex;
  wash: Hex;
  shm: HTMLCanvasElement;
  stars: Star[];
}

const MOON = '#e8e4f8';

export const skyBuild = (
  canvasOf: CanvasOf,
  { W, kitId }: { W: number; kitId: number },
  stops0: readonly Hex[],
  h: number,
  moon: Disc | null = null,
  sun: Disc | null = null,
): Sky => {
  const family = FAM[kitId];
  const stops = family?.sky ?? stops0;
  const sky = ditherV(canvasOf, W, h, stops, 8, 2);
  const horizon = family?.horizon ?? stops[stops.length - 1] ?? Vb[2];
  const middle = stops[Math.floor(stops.length / 2)] ?? horizon;
  const wash = mixc(family?.wash ?? mixLCH(horizon, middle, 0.55), Vb[3], 0.3);
  const shm = makeShimmer(canvasOf, Math.round(W * 1.6), h, mixc(horizon, '#ffffff', 0.3));
  const g = contextOf(sky);
  if (moon) {
    const [mx, my, mr] = moon;
    for (let y = -mr; y <= mr; y++)
      for (let x = -mr; x <= mr; x++) {
        const q = Math.hypot(x, y) / mr;
        if (q >= 1) continue;
        const k = q > 0.88 ? 0.25 : bay(x, y) < 0.15 && q > 0.4 ? 0.5 : 0.32;
        rect(g, mx + x, my + y, 1, 1, mixc(MOON, Vb[6], k));
      }
  }
  if (sun) {
    const [sx, sy, sr] = sun;
    for (let y = -sr; y <= sr; y++)
      for (let x = -sr; x <= sr; x++) {
        const q = Math.hypot(x, y) / sr;
        if (q < 1) rect(g, sx + x, sy + y, 1, 1, q > 0.9 ? DAWN.a : '#fbe6c2');
        else if (q < 1.6 && bay(x, y) < 0.5) rect(g, sx + x, sy + y, 1, 1, mixc(DAWN.b, DAWN.a, 0.5));
        else if (q < 2.4 && bay(x, y) < 0.2) rect(g, sx + x, sy + y, 1, 1, DAWN.b);
      }
  }
  const r = rng(5);
  const stars = Array.from({ length: Math.round((W * h) / (sun ? 5000 : 1500)) }, () => ({
    x: Math.floor(r() * W),
    y: Math.floor(r() * h * (sun ? 0.4 : 0.8)),
    p: r() * TAU,
  }));
  return { sky, horizon, wash, shm, stars };
};

export const drawShimmer = ({ X, W }: Paint, shm: HTMLCanvasElement, cx: number, cy: number) => {
  const o = -((cx * 0.05) % (W * 0.6));
  X.drawImage(shm, Math.round(o), Math.round(-cy * 0.5));
  if (o + shm.width < W) X.drawImage(shm, Math.round(o + shm.width), Math.round(-cy * 0.5));
};

export interface Far {
  hazeCol: Hex;
  city: HTMLCanvasElement;
  ridges: HTMLCanvasElement[];
  scrub: HTMLCanvasElement;
}

const mega = (g: G2, x: number, yb: number, w: number, h: number, col: Hex, hl: Hex) => {
  rect(g, x, yb - h, w, h, col);
  rect(g, x, yb - h, w, 1, hl);
  rect(g, x, yb - h, 1, h, hl);
  rect(g, x + Math.round(w * 0.3), yb - h - Math.round(h * 0.12), Math.round(w * 0.4), Math.round(h * 0.12), col);
  for (let y = yb - h + 6; y < yb - 4; y += 9) rect(g, x + 3, y, w - 6, 1, mixc(col, '#050518', 0.25));
  for (let y = yb - h + 10; y < yb - 4; y += 18) rect(g, x + w - 5, y, 2, 2, hl);
};

export const farPlanes = (
  canvasOf: CanvasOf,
  { W, H, kitId }: { W: number; H: number; kitId: number },
  seed: number,
  haze: Hex,
  HOR: number,
  megaOn: boolean,
): Far => {
  const hazeCol = FAM[kitId]?.haze ?? haze;
  const city = canvasOf(W * 2, HOR + 1);
  const cg = contextOf(city);
  if (megaOn) {
    const mc = mixc(Vb[2], hazeCol, 0.45);
    const hl = mixc(mc, '#ffffff', 0.18);
    mega(cg, W * 0.62, HOR + 1, 54, HOR * 0.72, mc, hl);
    mega(cg, W * 0.72, HOR + 1, 30, HOR * 0.5, mc, hl);
    mega(cg, W * 1.5, HOR + 1, 70, HOR * 0.85, mc, hl);
    mega(cg, W * 1.62, HOR + 1, 26, HOR * 0.44, mc, hl);
    rect(cg, W * 0.62, HOR * 0.42, W * 0.16, 2, mc);
    rect(cg, W * 0.62, HOR * 0.42, W * 0.16, 1, hl);
    for (let k = 0; k < 4; k++) {
      const x = W * (1.1 + k * 0.08);
      const h = HOR * (0.3 + (k % 2) * 0.1);
      rect(cg, x, HOR + 1 - h, 12, h, mc);
      rect(cg, x, HOR + 1 - h, 12, 1, hl);
    }
  }
  const mc = mixc(Vb[2], hazeCol, 0.42);
  monuments(cg, 0, W * 2, HOR + 1, HOR * 0.72, seed, mc, mixc(mc, '#ffffff', 0.16));
  monuments(cg, W * 0.3, W * 2, HOR + 1, HOR * 0.42, seed + 2, mixc(Vb[1], hazeCol, 0.22), mixc(Vb[1], hazeCol, 0.32));
  const ridges = [0, 1].map((i) => {
    const c = canvasOf(W * 2, HOR + 1);
    const g = contextOf(c);
    const rr = rng(seed + 31 + i);
    const col = i ? mixc(Vb[1], hazeCol, 0.35) : mixc(Vb[2], hazeCol, 0.3);
    let h = HOR * 0.2;
    for (let x = 0; x < W * 2; x += 2) {
      h = clamp(h + (rr() - 0.5) * 4, HOR * 0.08, HOR * (0.3 + i * 0.15));
      rect(g, x, HOR - h, 2, h + 1, col);
    }
    return c;
  });
  const scrub = canvasOf(W * 2, Math.round(H * 0.12));
  const sg = contextOf(scrub);
  const rs = rng(seed + 88);
  const fcol = mixc(Vb[1], hazeCol, 0.55);
  for (let x = 0; x < W * 2; x += 10 + Math.floor(rs() * 26))
    treeSil(sg, x, scrub.height, Math.round(scrub.height * (0.5 + rs() * 0.7)), seed + 600 + x, fcol);
  for (let x = 0; x < W * 2; x += 3) {
    const h = 2 + Math.floor(rs() * 5);
    rect(sg, x, scrub.height - h, 2, h, fcol);
  }
  return { hazeCol, city, ridges, scrub };
};

const twice = (X: G2, c: HTMLCanvasElement, o: number, W: number, y = 0) => {
  X.drawImage(c, Math.round(o), y);
  X.drawImage(c, Math.round(o + W * 2), y);
};

export const drawFar = ({ X, W }: Paint, far: Far, cx: number, HOR: number, horizon: Hex, PY: number) => {
  twice(X, far.city, wrapX(-cx * 0.08, W * 2), W);
  for (const [i, c] of far.ridges.entries()) twice(X, c, wrapX(-cx * (i ? 0.26 : 0.14), W * 2), W);
  X.fillStyle = mixc(Vb[2], horizon, 0.4);
  X.fillRect(0, HOR, W, PY + 8 - HOR);
  X.fillStyle = mixc(Vb[3], horizon, 0.4);
  for (let x = 0; x < W; x += 2) if (bay(x, HOR) < 0.5) X.fillRect(x, HOR, 2, 3);
  twice(X, far.scrub, wrapX(-cx * 0.45, W * 2), W, HOR + 3);
};

export const cliff = (
  g: G2,
  x: number,
  w: number,
  { LH }: { LH: number },
  seed: number,
  plate: boolean,
  v: Foliage,
) => {
  if (plate)
    plating(g, x, 0, w, LH, seed, {
      base: Vb[1],
      dark: Vb[0],
      lite: Vb[2],
      rivet: Vb[3],
      moss: MOSS[1],
      rust: '#4a2a4a',
    });
  else rock(g, x, 0, w, LH, seed, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.14 });
  const r = rng(seed + 9);
  for (let i = 0; i < Math.max(2, LH / 70); i++)
    vineL(g, x + Math.floor(r() * w), Math.floor(r() * LH * 0.6), 10 + Math.floor(r() * 24), seed + 20 + i, v);
};

export const overhang = (g: G2, x0: number, x1: number, d: number, seed: number, v: Foliage, tk: Trunk) => {
  rock(g, x0, 0, x1 - x0, d, seed, { base: Vb[1], lite: Vb[4], dark: Vb[0], moss: 0.06 });
  jag(g, x0, x1, d, 11, seed + 1, Vb[4]);
  jag(g, x0, x1, d, 9, seed + 1, Vb[1]);
  canopy(g, x0, x1, d * 0.9, seed + 2, v, tk);
  const r = rng(seed + 3);
  for (let i = 0; i < (x1 - x0) / 40; i++)
    vineL(g, x0 + Math.floor(r() * (x1 - x0)), d + 2, 8 + Math.floor(r() * 18), seed + 40 + i, v);
};

const BANK_V: Foliage = { o: '#04040f', d: '#060612', m: '#080816', l: '#0a0a1c', t: '#0a0a1c' };
const BANK_T: Trunk = { o: '#04040f', d: '#060612', m: '#080816' };

export const nearBank = (canvasOf: CanvasOf, { W, H }: { W: number; H: number }, seed: number) => {
  const bank = canvasOf(W * 2, H);
  const g = contextOf(bank);
  const rb = rng(seed);
  let top = H * 0.86;
  const pts: [number, number][] = [];
  for (let x = 0; x <= W * 2; x += 2) {
    top = clamp(top + (rb() - 0.5) * 3, H * 0.82, H * 0.9);
    pts.push([x, Math.round(top)]);
  }
  g.fillStyle = Vb[0];
  g.beginPath();
  g.moveTo(0, H + 2);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(W * 2, H + 2);
  g.closePath();
  g.fill();
  for (const [x, y] of pts) {
    if (rb() < 0.3) rect(g, x, y - 1 - Math.floor(rb() * 4), 1, 1 + Math.floor(rb() * 4), Vb[0]);
    if (rb() < 0.12) rect(g, x, y - 1, 1, 1, MOSS[1]);
  }
  grass(g, 0, W * 2, (pts[0]?.[1] ?? H) + 1, seed + 1, { d: Vb[0], l: '#13153a' }, 0.7);
  for (let k = 0; k < W * 2; k += W * 0.9) canopy(g, k + W * 0.3, k + W * 0.75, H * 0.12, seed + 2 + k, BANK_V, BANK_T);
  return bank;
};
