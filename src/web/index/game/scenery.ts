import { rng } from '~/shared/seededRandom';
import { keyWash, type Star } from './atmosphere';
import { type Play, SH, SW } from './engine';
import { bush, canopy, grass, mega, monuments, tree, treeSil, vineL } from './foliage';
import { bay, type CanvasOf, contextOf, ditherV, makeShimmer } from './kitDither';
import {
  AMB,
  B,
  clamp,
  DAWN,
  FAM,
  type Foliage,
  GROUND,
  type Hex,
  type LightKey,
  lerp,
  MOSS,
  mixc,
  mixLCH,
  rgba,
  TAU,
  TERR,
  type Trunk,
  toLCH,
  Vb,
} from './kitPalette';
import type { Built, Frame, Paint } from './level';
import { concrete, jag, masonry, PLATE, plating, rock, slab } from './materials';
import { type G2, rect } from './paint';
import { SC, sprPx } from './runner';
import type { View } from './view';

export interface LevelSpan {
  kitId: number;
  LW: number;
  PY: number;
  H: number;
}

export const interior = (
  canvasOf: CanvasOf,
  { kitId, LW, PY, H }: LevelSpan,
  g: G2,
  seed: number,
  v: Foliage,
  ceilH: number,
  builder: boolean,
  { bare = false, band }: { bare?: boolean; band?: (g: G2, y: number, h: number) => void } = {},
): Pick<Built, 'horizon' | 'wash'> & { skylight?: { x: number; w: number } } => {
  const family = FAM[kitId];
  let skylight: { x: number; w: number } | undefined;
  if (builder) {
    concrete(g, 0, 0, LW, PY, seed, !bare);
    const r = rng(seed + 1);
    for (let x = 90; !bare && x < LW - 60; x += 180 + Math.floor(r() * 120)) {
      rect(g, x, ceilH, 18, PY - ceilH, Vb[1]);
      rect(g, x, ceilH, 2, PY - ceilH, Vb[3]);
      rect(g, x + 16, ceilH, 2, PY - ceilH, Vb[0]);
    }
    if (family?.sky && !bare) {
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
  if (band) band(g, PY - 46, 46);
  else rect(g, 0, PY - 46, LW, 46, mixc(Vb[1], Vb[2], 0.4));
  rect(g, 0, PY - 46, LW, 2, Vb[0]);
  rect(g, 0, PY - 44, LW, 1, Vb[3]);
  const rb = rng(seed + 9);
  for (let x = 0; !band && x < LW; x += 60 + Math.floor(rb() * 50)) {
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

type Disc = readonly [x: number, y: number, r: number];

export interface Sky {
  sky: HTMLCanvasElement;
  horizon: Hex;
  wash: Hex;
  shm: HTMLCanvasElement;
  starA: number;
  stars: Star[];
  moon?: Disc;
  sun?: Disc;
}

const MOON = '#e8e4f8';

export const skyBuild = (
  canvasOf: CanvasOf,
  kitId: number,
  W: number,
  fallback: readonly Hex[],
  h: number,
  moon: Disc | null,
  sun: Disc | null,
): Sky => {
  const family = FAM[kitId];
  const stops = family?.sky ?? fallback;
  const sky = ditherV(canvasOf, W, h, stops, 8, 2);
  const horizon = family?.horizon ?? stops[stops.length - 1] ?? Vb[0];
  const wash = mixc(family?.wash ?? mixLCH(horizon, stops[Math.floor(stops.length / 2)] ?? horizon, 0.55), Vb[3], 0.3);
  const shm = makeShimmer(canvasOf, Math.round(W * 1.6), h, mixc(horizon, '#ffffff', 0.3));
  const starA = 1 - clamp((toLCH(stops[0] ?? Vb[0])[0] - 0.25) / 0.4);
  const g = contextOf(sky);
  if (moon) {
    const [mx, my, mr] = moon;
    for (let y = -mr; y <= mr; y++)
      for (let x = -mr; x <= mr; x++) {
        const q = Math.hypot(x, y) / mr;
        if (q < 1)
          rect(
            g,
            mx + x,
            my + y,
            1,
            1,
            q > 0.88
              ? mixc(MOON, Vb[6], 0.25)
              : bay(x, y) < 0.15 && q > 0.4
                ? mixc(MOON, Vb[6], 0.5)
                : mixc(MOON, Vb[6], 0.32),
          );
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
  const field = Array.from({ length: Math.round((W * h) / (sun ? 5000 : 1500)) }, () => ({
    x: Math.floor(r() * W),
    y: Math.floor(r() * h * (sun ? 0.4 : 0.8)),
    p: r() * TAU,
  }));
  return { sky, horizon, wash, shm, starA, stars: field, ...(moon && { moon }), ...(sun && { sun }) };
};

export const drawShimmer = ({ X, W }: Paint, shm: HTMLCanvasElement, cx: number, cy: number) => {
  const o = -((cx * 0.05) % (W * 0.6));
  X.drawImage(shm, Math.round(o), Math.round(-cy * 0.5));
  if (o + shm.width < W) X.drawImage(shm, Math.round(o + shm.width), Math.round(-cy * 0.5));
};

export interface Far {
  cityc: HTMLCanvasElement;
  far: HTMLCanvasElement[];
  scrub: HTMLCanvasElement;
  hazeCol: Hex;
}

export const farPlanes = (
  canvasOf: CanvasOf,
  kitId: number,
  { W, H }: Pick<View, 'W' | 'H'>,
  seed: number,
  fallbackHaze: Hex,
  HOR: number,
  megaOn: boolean,
): Far => {
  const hazeCol = FAM[kitId]?.haze ?? fallbackHaze;
  const cityc = canvasOf(W * 2, HOR + 1);
  const CG = contextOf(cityc);
  if (megaOn) {
    const mc = mixc(Vb[2], hazeCol, 0.45);
    const hl = mixc(mc, '#ffffff', 0.18);
    mega(CG, W * 0.62, HOR + 1, 54, HOR * 0.72, mc, hl);
    mega(CG, W * 0.72, HOR + 1, 30, HOR * 0.5, mc, hl);
    mega(CG, W * 1.5, HOR + 1, 70, HOR * 0.85, mc, hl);
    mega(CG, W * 1.62, HOR + 1, 26, HOR * 0.44, mc, hl);
    rect(CG, W * 0.62, HOR * 0.42, W * 0.16, 2, mc);
    rect(CG, W * 0.62, HOR * 0.42, W * 0.16, 1, hl);
    for (let k = 0; k < 4; k++) {
      const x = W * (1.1 + k * 0.08);
      const h = HOR * (0.3 + (k % 2) * 0.1);
      rect(CG, x, HOR + 1 - h, 12, h, mc);
      rect(CG, x, HOR + 1 - h, 12, 1, hl);
    }
  }
  const mc = mixc(Vb[2], hazeCol, 0.42);
  monuments(CG, 0, W * 2, HOR + 1, HOR * 0.72, seed, mc, mixc(mc, '#ffffff', 0.16));
  monuments(CG, W * 0.3, W * 2, HOR + 1, HOR * 0.42, seed + 2, mixc(Vb[1], hazeCol, 0.22), mixc(Vb[1], hazeCol, 0.32));
  const ridges = [mixc(Vb[2], hazeCol, 0.3), mixc(Vb[1], hazeCol, 0.35)];
  const far = ridges.map((col, i) => {
    const c = canvasOf(W * 2, HOR + 1);
    const G = contextOf(c);
    const rr = rng(seed + 31 + i);
    let h = HOR * 0.2;
    for (let x = 0; x < W * 2; x += 2) {
      h = clamp(h + (rr() - 0.5) * 4, HOR * 0.08, HOR * (0.3 + i * 0.15));
      rect(G, x, HOR - h, 2, h + 1, col);
    }
    return c;
  });
  const scrub = canvasOf(W * 2, Math.round(H * 0.12));
  const SB = contextOf(scrub);
  const rs2 = rng(seed + 88);
  const fcol = mixc(Vb[1], hazeCol, 0.55);
  for (let x = 0; x < W * 2; x += 10 + Math.floor(rs2() * 26))
    treeSil(SB, x, scrub.height, Math.round(scrub.height * (0.5 + rs2() * 0.7)), seed + 600 + x, fcol);
  for (let x = 0; x < W * 2; x += 3) {
    const h = 2 + Math.floor(rs2() * 5);
    rect(SB, x, scrub.height - h, 2, h, fcol);
  }
  return { cityc, far, scrub, hazeCol };
};

const PARALLAX = [0.14, 0.26] as const;

const drawWrapped = ({ X, W }: Paint, image: HTMLCanvasElement, cx: number, k: number, y: number) => {
  const o = wrapX(-cx * k, W * 2);
  X.drawImage(image, Math.round(o), y);
  X.drawImage(image, Math.round(o + W * 2), y);
};

export const drawFar = (paint: Paint, far: Far, cx: number, HOR: number, PY: number, horizon: Hex) => {
  const { X, W } = paint;
  drawWrapped(paint, far.cityc, cx, 0.08, 0);
  far.far.forEach((c, i) => {
    drawWrapped(paint, c, cx, PARALLAX[i] ?? 0, 0);
  });
  X.fillStyle = mixc(Vb[2], horizon, 0.4);
  X.fillRect(0, HOR, W, PY + 8 - HOR);
  X.fillStyle = mixc(Vb[3], horizon, 0.4);
  for (let x = 0; x < W; x += 2) if (bay(x, HOR) < 0.5) X.fillRect(x, HOR, 2, 3);
  drawWrapped(paint, far.scrub, cx, 0.45, HOR + 3);
};

export const cliff = (g: G2, x: number, w: number, LH: number, seed: number, plate: boolean, v: Foliage) => {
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
  for (let i = 0; i < (x1 - x0) / 40; i++) {
    const x = x0 + Math.floor(r() * (x1 - x0));
    vineL(g, x, d + 2, 8 + Math.floor(r() * 18), seed + 40 + i, v);
  }
};

export const shore = (g: G2, PY: number, seed: number, v: Foliage, x0: number, x1: number) => {
  slab(g, x0, PY, x1 - x0, 12, 3, 0, AMB, GROUND);
  masonry(g, x0, PY + 3, x1 - x0, 9, seed, { base: Vb[4], dark: Vb[3], lite: Vb[5], moss: null });
  rect(g, x0, PY, x1 - x0, 1, Vb[8]);
  const r = rng(seed + 1);
  for (let x = x0 + 4; x < x1 - 4; x += 3)
    if (r() < 0.3) rect(g, x, PY - 1, 1 + Math.floor(r() * 2), 1, MOSS[Math.floor(r() * 2)] ?? MOSS[0]);
  grass(g, x0 + 4, x1 - 4, PY, seed + 2, v, 0.5, '#b3ade2');
  for (let x = x0 + 4; x < x1 - 4; x += 4)
    if (r() < 0.2) {
      const h = 3 + Math.floor(r() * 7);
      rect(g, x, PY + 8 - h, 1, h, Vb[2]);
      if (r() < 0.5) rect(g, x, PY + 8 - h, 1, 1, MOSS[1]);
    }
};

const GROWTH = [
  [0.08, 0.36],
  [0.2, 0.44],
  [0.38, 0.3],
  [0.55, 0.4],
  [0.7, 0.32],
  [0.88, 0.38],
] as const;

export interface Ground {
  PY: number;
  H: number;
}

export const growth = (
  g: G2,
  { PY, H }: Ground,
  seed: number,
  v: Foliage,
  tk: Trunk,
  x0: number,
  x1: number,
  lit: number,
  skip?: (x: number) => boolean,
) => {
  const r = rng(seed);
  GROWTH.forEach(([u, hh], i) => {
    const x = Math.round(lerp(x0, x1, u));
    if (skip?.(x)) return;
    tree(g, x, PY, Math.round(H * hh), seed + 1 + i, v, tk, lit * (0.8 + 0.2 * (i % 2)));
  });
  for (let x = x0 + 8; x < x1 - 30; x += 22 + Math.floor(r() * 40)) {
    if (skip?.(x)) continue;
    const w = 14 + Math.floor(r() * 22);
    const h = 8 + Math.floor(r() * 12);
    bush(g, x, PY, w, h, seed + 10 + x, v, lit);
  }
};

export const undergrowth = (canvasOf: CanvasOf, LW: number, PY: number, seed: number, uv: Foliage) => {
  const uc = canvasOf(LW, PY + 6);
  const UG = contextOf(uc);
  const ru = rng(seed);
  for (let x = -10; x < LW; x += 10 + Math.floor(ru() * 16)) {
    const w = 12 + Math.floor(ru() * 18);
    const h = 10 + Math.floor(ru() * 16);
    bush(UG, x, PY + 4, w, h, seed + x, uv, 0.5);
  }
  return uc;
};

const FGV: Foliage = { o: '#04040f', d: '#060612', m: '#080816', l: '#0a0a1c', t: '#0a0a1c' };
const FGT: Trunk = { o: '#04040f', d: '#060612', m: '#080816' };

export const nearBank = (canvasOf: CanvasOf, W: number, H: number, seed: number) => {
  const fb = canvasOf(W * 2, H);
  const FB = contextOf(fb);
  const rb = rng(seed);
  let top = H * 0.86;
  const pts: [number, number][] = [];
  for (let x = 0; x <= W * 2; x += 2) {
    top = clamp(top + (rb() - 0.5) * 3, H * 0.82, H * 0.9);
    pts.push([x, Math.round(top)]);
  }
  FB.fillStyle = Vb[0];
  FB.beginPath();
  FB.moveTo(0, H + 2);
  for (const [x, y] of pts) FB.lineTo(x, y);
  FB.lineTo(W * 2, H + 2);
  FB.closePath();
  FB.fill();
  for (const [x, y] of pts) {
    if (rb() < 0.3) rect(FB, x, y - 1 - Math.floor(rb() * 4), 1, 1 + Math.floor(rb() * 4), Vb[0]);
    if (rb() < 0.12) rect(FB, x, y - 1, 1, 1, MOSS[1]);
  }
  grass(FB, 0, W * 2, (pts[0]?.[1] ?? 0) + 1, seed + 1, { d: Vb[0], l: '#13153a' }, 0.7);
  for (let k = 0; k < W * 2; k += W * 0.9) canopy(FB, k + W * 0.3, k + W * 0.75, H * 0.12, seed + 2 + k, FGV, FGT);
  return fb;
};

export const waterC = (canvasOf: CanvasOf, { W, H }: Pick<View, 'W' | 'H'>, PY: number, col: Hex) =>
  ditherV(canvasOf, W, Math.max(1, H - PY - 8), [mixc(col, Vb[2], 0.5), Vb[2], Vb[1], Vb[1], Vb[0]], 8);

export const ledge = (g: G2, x: number, y: number, w: number, key: LightKey, PY: number) => {
  slab(g, x, y, w, 6, 2, 0, key, GROUND);
  rect(g, x + w / 2 - 1, y + 6, 3, PY - y - 6, Vb[3]);
  rect(g, x + w / 2 - 1, y + 6, 1, PY - y - 6, Vb[5]);
  for (let k = 0; k < w; k += 5) rect(g, x + k, y, 1, 1, MOSS[1]);
};

const WATERLINE = 13;

export const mirroredRow = (PY: number, feetY: number, row: number) => PY + WATERLINE + (SH - 1 - row) + (PY - feetY);

export const reflect = (frame: Frame<Play>, mid: HTMLCanvasElement, PY: number, tint: Hex = Vb[2]) => {
  const { X, W, H, T, cx, play } = frame;
  const y0 = PY + WATERLINE;
  const n = Math.min(H - y0, Math.round(H * 0.26));
  X.globalAlpha = 0.38;
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(T * 4)) % 5 === 0) continue;
    const sh = Math.round(Math.sin(i * 0.45 + T * 2.2) * (1 + i * 0.05));
    const sy = PY - 1 - Math.floor(i * 1.15);
    if (sy < 0) break;
    X.drawImage(mid, cx, sy, W, 1, sh, y0 + i, W, 1);
  }
  X.globalAlpha = 1;
  X.fillStyle = rgba(tint, 0.32);
  X.fillRect(0, y0, W, n);
  const ch = play.runner;
  if (ch.hidden) return;
  const fx = Math.round(ch.x) - cx;
  const fy = Math.round(ch.y);
  const ox = fx - Math.floor(SW / 2);
  X.globalAlpha = 0.4;
  for (const [x, y, c] of sprPx(play, ch.face, 0)) {
    const ry = mirroredRow(PY, fy, y);
    if (c === SC.o || (y + Math.floor(T * 4)) % 5 === 0 || ry < y0 || ry >= y0 + n) continue;
    X.fillStyle = mixc(c, Vb[3], 0.5);
    X.fillRect(ox + x + Math.round(Math.sin(y * 0.5 + T * 2.2)), ry, 1, 1);
  }
  X.globalAlpha = 1;
};
