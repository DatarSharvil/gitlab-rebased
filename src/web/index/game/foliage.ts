import { rng } from '../stageLayouts';
import type { Foliage, Hex } from './kitPalette';
import { type G2, rect } from './paint';

export const blob = (g: G2, cx0: number, cy0: number, r0: number, col: Hex) => {
  const cx = Math.round(cx0);
  const cy = Math.round(cy0);
  const r = Math.max(1, Math.round(r0));
  for (let y = -r; y <= r; y++) {
    const w = Math.round(y < 0 ? r - Math.abs(y) * 0.55 : r * 0.95 - Math.abs(y) * 0.8);
    if (w < 0) continue;
    rect(g, cx - w, cy + y, w * 2 + 1, 1, col);
  }
};

type Cluster = [x: number, y: number, r: number];

export const bush = (g: G2, x: number, y: number, w: number, h: number, seed: number, p: Foliage, lit = 1) => {
  const r = rng(seed);
  const n = 3 + Math.floor(w / 6);
  const cs: Cluster[] = [];
  for (let i = 0; i < n; i++)
    cs.push([
      x + w * (0.1 + 0.8 * (i / (n - 1 || 1))) + (r() - 0.5) * w * 0.2,
      y - h * 0.3 - r() * h * 0.45,
      h * 0.16 + r() * h * 0.22,
    ]);
  for (let i = 0; i < n; i++) {
    const [cx, cy, rr] = cs[i] as Cluster;
    if (r() < 0.7) cs.push([cx + (r() - 0.5) * rr * 1.6, cy - rr * (0.4 + r() * 0.6), rr * (0.4 + r() * 0.4)]);
  }
  for (const [cx, cy, rr] of cs) blob(g, cx, cy, rr + 1, p.o);
  for (const [cx, cy, rr] of cs) blob(g, cx, cy, rr, p.d);
  for (const [cx, cy, rr] of cs) {
    blob(g, cx + rr * 0.1, cy - rr * 0.25, rr * 0.6, p.m);
    if (r() < 0.85 * lit && rr > 2) blob(g, cx + rr * 0.3, cy - rr * 0.45, rr * 0.28, p.l);
  }
  for (let i = 0; i < w * h * 0.02 * lit; i++) {
    const [cx, cy, rr] = cs[Math.floor(r() * n)] as Cluster;
    const a = r() * Math.PI;
    const d = rr * (0.5 + r() * 0.5);
    if (Math.sin(a) > 0) rect(g, cx + Math.cos(a) * d, cy - Math.sin(a) * d, 1, 1, r() < 0.3 ? p.t : p.l);
  }
  for (let i = 0; i < w * 0.3; i++) {
    const [cx, cy, rr] = cs[Math.floor(r() * n)] as Cluster;
    rect(g, cx + (r() - 0.5) * rr * 1.4, cy + rr * 0.3 + r() * rr * 0.6, 1, 1, p.o);
  }
};

export const vineL = (g: G2, x: number, y: number, len: number, seed: number, p: Foliage) => {
  const r = rng(seed);
  let xx = x;
  for (let i = 0; i < len; i++) {
    if (r() < 0.2) xx += r() < 0.5 ? -1 : 1;
    rect(g, xx, y + i, 1, 1, p.d);
    if (i % 4 === 2) {
      const side = (i >> 2) % 2 ? 1 : -1;
      rect(g, xx + side, y + i, 2, 1, p.m);
      rect(g, xx + side * 2, y + i - 1, 1, 1, p.l);
    }
  }
  rect(g, xx, y + len, 1, 2, p.l);
};
