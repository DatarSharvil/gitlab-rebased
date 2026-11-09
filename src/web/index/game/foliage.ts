import { rng } from '~/shared/seededRandom';
import { type Foliage, type Hex, mixc, type Trunk } from './kitPalette';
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

export const tree = (g: G2, x: number, y: number, h: number, seed: number, p: Foliage, tk: Trunk, lit = 1) => {
  const r = rng(seed);
  const tw = 2 + Math.round(h * 0.045);
  const top = y - h * 0.58;
  for (let yy = y; yy > top; yy--) {
    const t = (y - yy) / (y - top);
    const w = Math.max(2, Math.round(tw * (1 - t * 0.5)));
    rect(g, x - w / 2, yy, w, 1, tk.d);
    rect(g, x - w / 2, yy, 1, 1, tk.o);
    if (yy % 7 === 0) rect(g, x + w / 2 - 2, yy, 1, 1, tk.m);
  }
  rect(g, x - tw, y - 2, tw * 2, 2, tk.o);
  const tiers = 4 + Math.floor(r() * 2);
  const span = h * 0.46;
  let ty = top + h * 0.16;
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers;
    const w = span * (1 - k * 0.68);
    const th = Math.round(h * 0.1 * (1 - k * 0.3));
    const lean = (r() - 0.5) * w * 0.3;
    for (let j = 0; j < th; j++) {
      const u = j / th;
      const ww = Math.max(3, w * (1 - u * 0.5) + (r() - 0.5) * 3);
      const x0 = Math.round(x - ww / 2 + lean * u);
      rect(g, x0, ty - j, ww, 1, j === th - 1 ? p.l : u > 0.55 ? p.m : u < 0.25 ? p.o : p.d);
      rect(g, x0, ty - j, 1, 1, p.o);
      rect(g, x0 + ww - 1, ty - j, 1, 1, p.o);
    }
    for (let q = 0; q < w * 0.3 * lit; q++)
      rect(g, x - w / 2 + r() * w * 0.9, ty - th + 1 + r() * 3, 1, 1, r() < 0.4 ? p.t : p.l);
    for (let q = 0; q < w * 0.3; q++) rect(g, x - w / 2 + r() * w, ty + 1 - r() * 3, 1, 2, p.o);
    if (i < tiers - 1) {
      const dir = r() < 0.5 ? -1 : 1;
      for (let k2 = 0; k2 < w * 0.16; k2++) rect(g, x + dir * k2, ty - th - k2 * 0.4, 2, 1, tk.d);
    }
    ty -= th - 2;
  }
};

export const treeSil = (g: G2, x: number, y: number, h: number, seed: number, col: Hex) => {
  const r = rng(seed);
  const tw = 2 + Math.round(h * 0.04);
  rect(g, x - tw / 2, y - h * 0.6, tw, h * 0.6, col);
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++)
    blob(g, x + (r() - 0.5) * h * 0.6, y - h * 0.6 - r() * h * 0.3, h * 0.16 + r() * h * 0.16, col);
};

export const grass = (
  g: G2,
  x0: number,
  x1: number,
  y: number,
  seed: number,
  p: Pick<Foliage, 'd' | 'l'>,
  dens = 0.5,
  fl: Hex | null = null,
) => {
  const r = rng(seed);
  for (let x = x0; x < x1; x += 2) {
    if (r() > dens) continue;
    const h = 2 + Math.floor(r() * 4);
    const lean = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < h; k++) rect(g, x + (k > h - 2 ? lean : 0), y - 1 - k, 1, 1, k === h - 1 ? p.l : p.d);
    if (fl && r() < 0.08) rect(g, x + lean, y - h - 1, 1, 1, fl);
  }
};

export const canopy = (g: G2, x0: number, x1: number, depth: number, seed: number, p: Foliage, tk: Trunk) => {
  const r = rng(seed);
  for (let x = x0; x < x1; x += 10 + r() * 14) {
    const d = depth * (0.5 + r() * 0.6);
    const rr = d * 0.32;
    blob(g, x, d - rr - 2, rr + 2, p.o);
    blob(g, x, d - rr - 2, rr, p.d);
    blob(g, x + rr * 0.2, d - rr - 4, rr * 0.6, p.m);
    if (r() < 0.5) blob(g, x - rr * 0.3, d - rr * 1.2, rr * 0.35, p.l);
  }
  for (let x = x0; x < x1; x += 3) {
    const d = depth * (0.45 + r() * 0.5);
    for (let k = 0; k < 3; k++) if (r() < 0.6) rect(g, x + k, d + Math.floor(r() * 4), 1, 1, p.o);
    if (r() < 0.3) rect(g, x, d - 2, 1, 1, p.l);
  }
  for (let x = x0 + 6; x < x1; x += 26 + r() * 40) rect(g, x, 0, 3, depth * 0.4, tk.d);
  for (let x = x0 + 10; x < x1; x += 18 + r() * 30)
    vineL(g, x, depth * 0.6, 8 + Math.floor(r() * depth * 0.9), seed + Math.floor(x), p);
};

export const monuments = (
  g: G2,
  x0: number,
  x1: number,
  base: number,
  maxH: number,
  seed: number,
  col: Hex,
  hl: Hex,
) => {
  const r = rng(seed);
  const dk = mixc(col, '#050518', 0.18);
  let x = x0;
  while (x < x1) {
    const k = r();
    const w = 24 + Math.floor(r() * 50);
    const h = maxH * (0.3 + r() * 0.7);
    if (k < 0.3) {
      rect(g, x, base - h, w, h, col);
      rect(g, x, base - h, w, 2, hl);
      const cw = Math.round(w * (0.3 + r() * 0.4));
      const cx = x + (r() < 0.5 ? -cw * 0.4 : w - cw * 0.6);
      const cy = base - h + h * (0.1 + r() * 0.3);
      rect(g, cx, cy, cw, Math.round(h * 0.08), col);
      rect(g, cx, cy, cw, 1, hl);
    } else if (k < 0.5) {
      const n = 3 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const ww = w * (1 - (i / n) * 0.7);
        const hh = h / n;
        rect(g, x + (w - ww) / 2, base - hh * (i + 1), ww, hh, col);
        rect(g, x + (w - ww) / 2, base - hh * (i + 1), ww, 1, hl);
      }
    } else if (k < 0.65) {
      rect(g, x, base - h, w, h, col);
      g.fillStyle = dk;
      g.fillRect(x + Math.round(w * 0.25), base - Math.round(h * 0.6), Math.round(w * 0.5), Math.round(h * 0.6));
      g.beginPath();
      g.arc(x + w / 2, base - Math.round(h * 0.6), Math.round(w * 0.25), Math.PI, 0);
      g.fill();
      rect(g, x, base - h, w, 2, hl);
    } else if (k < 0.82) {
      const bw = w * 2.2;
      const bh = Math.max(3, Math.round(h * 0.1));
      const by = base - h * 0.7;
      rect(g, x, by, bw, bh, col);
      rect(g, x, by, bw, 1, hl);
      for (let px = x + 6; px < x + bw - 4; px += 18 + Math.floor(r() * 14))
        rect(g, px, by + bh, 4, base - by - bh, col);
      x += bw - w;
    } else {
      const rr = Math.round(w * 0.6);
      g.fillStyle = col;
      g.beginPath();
      g.arc(x + w / 2, base, rr, Math.PI, 0);
      g.fill();
      rect(g, x + w / 2 - 1, base - rr - 6, 2, 6, col);
      for (let a = 0.3; a < Math.PI - 0.3; a += 0.4)
        rect(g, x + w / 2 + Math.cos(a) * (rr - 1) - 1, base - Math.sin(a) * (rr - 1), 2, 1, hl);
    }
    x += w + 30 + Math.floor(r() * 70);
  }
};

export const mega = (g: G2, x: number, yb: number, w: number, h: number, col: Hex, hl: Hex) => {
  rect(g, x, yb - h, w, h, col);
  rect(g, x, yb - h, w, 1, hl);
  rect(g, x, yb - h, 1, h, hl);
  rect(g, x + Math.round(w * 0.3), yb - h - Math.round(h * 0.12), Math.round(w * 0.4), Math.round(h * 0.12), col);
  for (let y = yb - h + 6; y < yb - 4; y += 9) rect(g, x + 3, y, w - 6, 1, mixc(col, '#050518', 0.25));
  for (let y = yb - h + 10; y < yb - 4; y += 18) rect(g, x + w - 5, y, 2, 2, hl);
};
