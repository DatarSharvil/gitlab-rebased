import { rng } from '~/shared/seededRandom';
import {
  AMB,
  B,
  clamp,
  type Foliage,
  type Hex,
  type LightKey,
  type Material,
  MOSS,
  mixc,
  STONE,
  Vb,
} from './kitPalette';
import { type G2, rect } from './paint';

export const MK = 4;
export const PT = 6;

export const m4 = (g: G2, x: number, y: number, c: string) => rect(g, x, y, MK, MK, c);

export const dlink = (g: G2, x1: number, y1: number, x2: number, y2: number, c: string, u = 1) => {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const n = Math.floor((length / PT) * clamp(u));
  for (let i = 0; i <= n; i++) {
    const q = (i * PT) / length;
    m4(g, x1 + (x2 - x1) * q - 2, y1 + (y2 - y1) * q - 2, c);
  }
};

export const bead = (g: G2, x: number, y: number, c: string, n = 2) => {
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) m4(g, x + (a - (n - 1) / 2) * PT - 2, y + (b - (n - 1) / 2) * PT - 2, c);
};

export interface Plate {
  base: Hex;
  dark: Hex;
  lite: Hex;
  rivet: Hex;
  moss: Hex | null;
  rust: Hex | null;
}

export const PLATE: Plate = { base: Vb[2], dark: Vb[1], lite: Vb[3], rivet: Vb[4], moss: MOSS[1], rust: '#4a2a4a' };

export const slab = (
  g: G2,
  x: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  warm = 0,
  key: LightKey = AMB,
  st: Material = STONE,
) => {
  const top = mixc(st.t, key.a, warm * 0.85);
  const front = mixc(st.f, key.c, warm * 0.5);
  const edge = mixc(st.edge, key.b, warm);
  rect(g, x, y + depth, w, h - depth, front);
  rect(g, x + w - 2, y + depth, 2, h - depth, mixc(st.s, key.c, warm * 0.3));
  rect(g, x, y, w, depth, top);
  rect(g, x, y, w, 1, edge);
  g.fillStyle = mixc(st.seam, key.c, warm * 0.4);
  for (let yy = y + depth + 3; yy < y + h - 1; yy += 4) g.fillRect(Math.round(x + 1), yy, Math.round(w - 3), 1);
};

export interface Masonry {
  base: Hex;
  dark: Hex;
  lite: Hex;
  moss: Hex | null;
}

export const masonry = (g: G2, x: number, y: number, w: number, h: number, seed: number, p: Masonry) => {
  const r = rng(seed);
  rect(g, x, y, w, h, p.base);
  let yy = y;
  let row = 0;
  while (yy < y + h) {
    const bh = Math.min(5 + Math.floor(r() * 3), y + h - yy);
    let xx = x - (row % 2 ? Math.floor(r() * 8) : 0);
    while (xx < x + w) {
      const bw = 8 + Math.floor(r() * 12);
      const bx = Math.max(x, xx);
      const bw2 = Math.min(x + w, xx + bw) - bx;
      if (bw2 > 0) {
        const shade = r();
        rect(g, bx, yy, bw2, bh, shade < 0.25 ? p.dark : shade < 0.4 ? p.lite : p.base);
        rect(g, bx, yy, bw2, 1, p.lite);
        rect(g, bx, yy, 1, bh, p.lite);
        rect(g, bx + bw2 - 1, yy, 1, bh, p.dark);
        rect(g, bx, yy + bh - 1, bw2, 1, p.dark);
        if (r() < 0.2) {
          const cx = bx + 1 + Math.floor(r() * (bw2 - 2));
          const cl = 1 + Math.floor(r() * 3);
          for (let k = 0; k < cl; k++) rect(g, cx + (k % 2), yy + 1 + k, 1, 1, p.dark);
        }
        if (row === 0 && r() < 0.5 && p.moss)
          rect(g, bx + Math.floor(r() * Math.max(1, bw2 - 3)), yy, 2 + Math.floor(r() * 3), 1, p.moss);
      }
      xx += bw;
    }
    yy += bh;
    row++;
  }
};

export const hazard = (g: G2, x: number, y: number, w: number, h: number, a: Hex = Vb[3], b: Hex = Vb[1]) => {
  rect(g, x, y, w, h, b);
  for (let k = -h; k < w; k += 6)
    for (let j = 0; j < h; j++)
      rect(g, Math.max(x, Math.min(x + w - 1, x + k + j)), y + j, Math.min(3, x + w - (x + k + j)), 1, a);
};

export const plating = (g: G2, x: number, y: number, w: number, h: number, seed: number, p: Plate) => {
  const r = rng(seed);
  rect(g, x, y, w, h, p.base);
  let yy = y;
  while (yy < y + h) {
    const ph = Math.min(6 + Math.floor(r() * 5), y + h - yy);
    let xx = x - Math.floor(r() * 10);
    while (xx < x + w) {
      const pw = 10 + Math.floor(r() * 16);
      const bx = Math.max(x, xx);
      const bw = Math.min(x + w, xx + pw) - bx;
      if (bw > 1) {
        const v = r();
        rect(g, bx, yy, bw, ph, v < 0.2 ? p.dark : v < 0.3 ? p.lite : p.base);
        rect(g, bx, yy, bw, 1, p.lite);
        rect(g, bx + bw - 1, yy, 1, ph, p.dark);
        rect(g, bx, yy + ph - 1, bw, 1, p.dark);
        if (bw > 6 && ph > 5) {
          rect(g, bx + 1, yy + 1, 1, 1, p.rivet);
          rect(g, bx + bw - 3, yy + 1, 1, 1, p.rivet);
          rect(g, bx + 1, yy + ph - 3, 1, 1, p.rivet);
          rect(g, bx + bw - 3, yy + ph - 3, 1, 1, p.rivet);
        }
        if (r() < 0.14 && bw > 9) for (let k = 0; k < 3; k++) rect(g, bx + 3, yy + 2 + k * 2, bw - 6, 1, p.dark);
        if (r() < 0.05) rect(g, bx + bw - 4, yy + 2, 1, 1, r() < 0.5 ? Vb[10] : AMB.a);
        if (r() < 0.2 && p.moss)
          rect(
            g,
            bx + Math.floor(r() * Math.max(1, bw - 3)),
            yy + ph - 2 + (r() < 0.5 ? -ph + 2 : 0),
            2 + Math.floor(r() * 4),
            1,
            p.moss,
          );
        if (r() < 0.15 && p.rust)
          rect(g, bx + Math.floor(r() * Math.max(1, bw - 2)), yy + 1 + Math.floor(r() * (ph - 2)), 1, 2, p.rust);
      }
      xx += pw;
    }
    yy += ph;
  }
};

export const terminal = (g: G2, x: number, y: number, w: number, h: number, seed: number) => {
  plating(g, x - 4, y - 4, w + 8, h + 8, seed, PLATE);
  rect(g, x, y, w, h, '#07081e');
  rect(g, x, y, w, 1, Vb[3]);
  rect(g, x, y + h - 1, w, 1, Vb[1]);
  hazard(g, x - 4, y + h + 4, w + 8, 2, Vb[4], Vb[1]);
  rect(g, x + w / 2 - 1, y + h + 6, 3, 8, Vb[2]);
};

export interface Screen {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const termFill = (g: G2, t: Screen, value: number, max: number, col: Hex, time: number) => {
  const cols = Math.floor((t.w - 8) / PT);
  const rows = Math.floor((t.h - 8) / PT);
  const n = Math.round(clamp(value / max) * cols * rows);
  let k = 0;
  for (let r = 0; r < rows; r++)
    for (let q = 0; q < cols; q++, k++) {
      const x = t.x + 4 + q * PT;
      const y = t.y + 4 + r * PT;
      if (k < n) m4(g, x, y, k === n - 1 && Math.floor(time * 6) % 2 ? Vb[11] : col);
      else rect(g, x + 1, y + 1, 2, 2, Vb[2]);
    }
};

export const concrete = (g: G2, x: number, y: number, w: number, h: number, seed: number, slits = true) => {
  const r = rng(seed);
  rect(g, x, y, w, h, Vb[2]);
  for (let yy = y; yy < y + h; yy += 3) if (r() < 0.4) rect(g, x, yy, w, 1, mixc(Vb[2], Vb[3], 0.4));
  let xx = x;
  while (xx < x + w) {
    const pw = 44 + Math.floor(r() * 44);
    rect(g, xx, y, 1, h, Vb[1]);
    rect(g, xx + 1, y, 1, h, mixc(Vb[3], Vb[4], 0.4));
    for (let k = 0; k < 3; k++)
      rect(g, xx + 6 + Math.floor(r() * (pw - 12)), y + 8 + Math.floor(r() * (h - 16)), 1, 1, Vb[1]);
    if (r() < 0.5 && pw > 30) {
      const sx = xx + Math.floor(pw * 0.5);
      const sh = Math.round(h * (0.3 + r() * 0.4));
      const sy = y + Math.round((h - sh) * r() * 0.6);
      if (slits) {
        rect(g, sx, sy, 3, sh, Vb[0]);
        rect(g, sx + 1, sy + 1, 1, sh - 2, mixc(AMB.a, Vb[0], 0.5));
      }
    }
    xx += pw;
  }
};

export const padDraw = (g: G2, x: number, y: number, w: number) => {
  rect(g, x - 3, y, w + 6, 4, Vb[3]);
  rect(g, x - 3, y, w + 6, 1, Vb[7]);
  rect(g, x - 1, y + 1, w + 2, 1, Vb[1]);
  hazard(g, x - 3, y + 4, w + 6, 2, Vb[4], Vb[1]);
  for (let k = 0; k < 4; k++) rect(g, x + 2 + k * Math.round((w - 4) / 3), y + 1, 1, 1, Vb[8]);
};

export interface Rock {
  base?: Hex;
  lite?: Hex;
  dark?: Hex;
  moss?: number;
}

export const rock = (g: G2, x: number, y: number, w: number, h: number, seed: number, opt: Rock = {}) => {
  const r = rng(seed);
  const base = opt.base ?? Vb[0];
  const lite = opt.lite ?? Vb[2];
  const dark = opt.dark ?? '#050518';
  rect(g, x, y, w, h, base);
  for (let yy = y; yy < y + h; yy += 6) {
    const off = Math.floor(r() * 9);
    for (let xx = x - off; xx < x + w; xx += 9 + Math.floor(r() * 6)) {
      const bw = 7 + Math.floor(r() * 6);
      const bx = Math.max(x, xx);
      const bw2 = Math.min(x + w, xx + bw) - bx;
      if (bw2 <= 0) continue;
      rect(g, bx, yy, bw2, 1, r() < 0.5 ? dark : base);
      if (r() < 0.35) rect(g, bx, yy + 1, 1, 5, dark);
      if (r() < 0.18) rect(g, bx + 1, yy + 1, bw2 - 1, 1, lite);
      if (r() < (opt.moss ?? 0.12))
        rect(
          g,
          bx + 1 + Math.floor(r() * Math.max(1, bw2 - 2)),
          yy + 2 + Math.floor(r() * 3),
          1 + Math.floor(r() * 2),
          1,
          MOSS[Math.floor(r() * 3)] ?? MOSS[0],
        );
    }
  }
};

export const jag = (g: G2, x0: number, x1: number, y: number, amp: number, seed: number, col: Hex, down = true) => {
  const r = rng(seed);
  let h = amp * 0.5;
  for (let x = x0; x < x1; x += 2) {
    h = clamp(h + (r() - 0.5) * amp * 0.5, amp * 0.2, amp);
    const hh = Math.round(h);
    rect(g, x, down ? y : y - hh, 2, hh, col);
  }
};

export const wrapVine = (g: G2, x: number, y: number, w: number, h: number, seed: number, p: Foliage) => {
  const r = rng(seed);
  let yy = y + h;
  let xx = x + Math.floor(r() * w);
  let dir = 1;
  while (yy > y) {
    rect(g, xx, yy, 1, 1, p.d);
    if (r() < 0.6) xx += dir;
    if (xx <= x || xx >= x + w - 1) dir = -dir;
    if (yy % 5 === 0) {
      rect(g, xx + dir, yy, 2, 1, p.m);
      rect(g, xx + dir * 2, yy - 1, 1, 1, p.l);
    }
    yy--;
  }
};

export interface Fire {
  a: Hex;
  b: Hex;
  c: Hex;
}

export const FIRE: Fire = { b: B.sand, a: B.gold, c: B.o500 };
export const FIRE_O: Fire = { b: B.o300, a: B.o500, c: B.r600 };
export const FIRE_V: Fire = { b: '#e1d8f9', a: '#a997e1', c: '#5b46b8' };
export const FIRE_G: Fire = { b: '#fada9c', a: '#f7b951', c: '#e95f21' };

export const lantern = (g: G2, x: number, y: number, on = true) => {
  rect(g, x, y - 16, 2, 16, Vb[3]);
  rect(g, x, y - 16, 1, 16, Vb[5]);
  rect(g, x - 3, y - 23, 8, 8, Vb[2]);
  rect(g, x - 2, y - 22, 6, 6, on ? AMB.a : Vb[1]);
  if (on) rect(g, x - 1, y - 21, 4, 2, AMB.b);
  rect(g, x - 3, y - 15, 8, 1, Vb[3]);
};

export const flame = (g: G2, x: number, y: number, time: number, seed: number, scale = 1, p: Fire = FIRE) => {
  const r = rng(seed + Math.floor(time * 14));
  const h = Math.round((6 + r() * 4) * scale);
  for (let i = 0; i < h; i++) {
    const w = Math.max(1, Math.round((h - i) * 0.55 * scale));
    const c = i < h * 0.3 ? p.b : i < h * 0.75 ? p.a : p.c;
    rect(g, x - w / 2 + (r() < 0.3 ? 1 : 0), y - i, w, 1, c);
  }
  rect(g, x, y - h - 1 - (r() < 0.5 ? 1 : 0), 1, 1, p.b);
};
