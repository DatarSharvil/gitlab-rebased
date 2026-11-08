import { rng } from '../stageLayouts';
import { keyWash } from './atmosphere';
import { vineL } from './foliage';
import { type CanvasOf, ditherV } from './kitDither';
import { AMB, B, FAM, type Foliage, MOSS, mixc, rgba, TAU, TERR, Vb } from './kitPalette';
import type { Built, Paint } from './level';
import { concrete, masonry, PLATE, plating, slab } from './materials';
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
