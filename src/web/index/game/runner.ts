import { rng } from '~/shared/seededRandom';
import { beam, glowAt, soft } from './atmosphere';
import { collected, glitch, type Play, RANGE, SH, SW, visorOrigin, visorStage } from './engine';
import { bay } from './kitDither';
import { clamp, DAWN, eo, HC, lerp, mixc, ORANGE, rgba, TAU, Vb } from './kitPalette';
import type { Frame } from './level';
import { type G2, rect } from './paint';
import { duoDraw, duoW, glyph } from './pixelType';

const SPR = `
.......oo......oo.......
......oEEo....oEEo......
......oEeEoooooEeEo.....
......ooEhhhhhhhEoo.....
.......ohhhhhhhhhcco....
.......ohhhhhhhhhhhco...
......ohhhommmmmmmhco...
......ohhommmmmmmmmoo...
......ohhomFVVWVVVVmo...
......ohhomFvvVVVVvmo...
......ohhommFmmMMMFmo...
.......ohhommmFMFmmo....
.......oohhhhommmoho....
......oAAaAchhhhhhhco...
.....oAaAAAAhhhhhhhhco..
.....oAAAAAhhhhhhhhhco..
....oochhhhhhhhhhhhhhco.
...oTochhhhhhhhhhhhhhco.
..oUtTochhhhhhhhhhhhhco.
.oUtTtTochhhhhhhhhhhhco.
.oUtTtochhhhhhhhhhhhhco.
..oTtToochhhhhhhhhhhco..
...oooochhhhohhhhhhhco..`
  .trim()
  .split('\n');

const LEGS = {
  idle: `.......ohhhoo.ohhhhhhco.
.......ohhho...ohhhhho..
........ohho....ohhoh...
........oAAo....oAAo.o..
........oAAo....oAAo....
........obbo....obbo....
.......obbbbo..obbbbo...
.......ogggbo..ogggbo...
.......ooooo...ooooo....`,
  r1: `.......ohhhoo.ohhhhhhco.
......ohhho.....ohhhhho.
.....ohhoo.......ohhoh..
....oAAo..........oAAo..
...oAAo............oAAo.
...obbo............obbo.
..obbbbo..........obbbbo
..ogggbo..........ogggbo
..ooooo............ooooo`,
  r2: `.......ohhhoo.ohhhhhhco.
.......ohhho...ohhhhho..
........ohho....ohhoh...
........oAAo...oAAo.....
........oAAo...oAAo.....
........obboo..obbo.....
.......obbbbo.obbbbo....
.......ogggbo.ogggbo....
.......ooooo..ooooo.....`,
  jump: `.......ohhhoo.ohhhhhhco.
.......ohhho...ohhhhho..
........ohhoo..oohhoh...
.......oAAAo..oAAAo.o...
......oAAo....obbbo.....
......obbbbo..ogggbo....
.....obbbbbo..ooooo.....
.....ogggbo.............
.....ooooo..............`,
} as const;

const LEG_ROWS = Object.fromEntries(Object.entries(LEGS).map(([key, rows]) => [key, rows.split('\n')])) as Record<
  keyof typeof LEGS,
  string[]
>;

export const SC: Readonly<Record<string, string>> = {
  o: '#0a0a18',
  E: '#9a97a6',
  e: '#2c2836',
  h: '#3b2f46',
  c: '#5a4a66',
  m: '#1e1a28',
  F: '#8d8a98',
  V: '#ffd27a',
  v: ORANGE,
  W: '#fff6e0',
  M: '#d8d6de',
  A: '#8d8c9a',
  a: '#d2d0d8',
  T: '#8a8796',
  t: '#2a2733',
  U: '#c9c7cf',
  b: '#16151f',
  g: ORANGE,
};

const RUN = { acc: ORANGE, glow: '#ffd27a' } as const;

export const RUNNER_GLOW = RUN.glow;

type Px = [x: number, y: number, col: string];

const colour = (key: string) => SC[key] ?? '#000000';

export const sprPx = (play: Play, fr: number, face: number, air: boolean, spin: number, flare = 0): Px[] => {
  const ch = play.runner;
  const T = play.T;
  const out: Px[] = [];
  const run = Math.abs(ch.vx) > 20 || air;
  const wave = Math.floor(ch.walk * 9) % 2;
  const legs = air ? LEG_ROWS.jump : fr ? LEG_ROWS[fr === 1 ? 'r1' : 'r2'] : LEG_ROWS.idle;
  for (let r = 0; r < SH; r++) {
    const row = (r < SPR.length ? SPR[r] : legs[r - SPR.length]) ?? '';
    const lean = run && r < 13 ? 1 : 0;
    const trail = r >= 16 && r <= 22 ? (air ? -(r - 16) * 0.3 : run ? -1 - wave : 0) : 0;
    const tailLift = r >= 17 && r <= 21 && air ? -2 : 0;
    for (let q = 0; q < row.length; q++) {
      const k = row[q] ?? '.';
      if (k === '.') continue;
      let col = colour(k);
      if ((k === 'V' || k === 'v' || k === 'W') && ch.blink > 0) col = '#5a3a2e';
      const isTrail =
        k === 'T' || k === 't' || k === 'U' || (q < 8 && r >= 16 && r <= 22 && (k === 'h' || k === 'c' || k === 'o'));
      const qq = q + lean + (isTrail ? Math.round(trail) : 0);
      const rr = r + (isTrail ? tailLift : 0);
      if (spin && (k === 'T' || k === 't' || k === 'U')) continue;
      out.push([face > 0 ? qq : SW - 1 - qq, rr, col]);
    }
  }
  const n = collected(play);
  if (n > 0) {
    const hem: number[] = [];
    out.forEach(([, y, c], i) => {
      if (c === SC.h && y >= 18) hem.push(i);
    });
    hem.sort((a, b) => (out[b]?.[1] ?? 0) - (out[a]?.[1] ?? 0) || (out[a]?.[0] ?? 0) - (out[b]?.[0] ?? 0));
    for (let k = 0; k < Math.min(n, 8); k++)
      for (let j = 0; j < 5; j++) {
        const idx = hem[(k * 7 + j * 3) % hem.length];
        const px = idx === undefined ? undefined : out[idx];
        if (px) px[2] = HC(k * 8 + j * 3, T);
      }
    if (n >= 4)
      for (const px of out)
        if (px[2] === SC.h && px[1] >= 23 && (px[0] + px[1]) % 2 === 0) px[2] = HC(px[0] * 3 + px[1], T * 0.8);
    if (n >= 6)
      for (const px of out) {
        const [x, y, c] = px;
        if ((c === SC.h || c === SC.c) && y >= 16 && y <= 22 && (x < 8 || x > SW - 9) && (x + y) % 3 === 0)
          px[2] = HC(x * 4 + y * 2, T * 0.6);
      }
    out.forEach((px, i) => {
      const c = px[2];
      if (n >= 3 && c === SC.U) px[2] = HC(20 + i, T);
      if (n >= 5 && c === SC.a) px[2] = HC(40 + i, T * 0.7);
      if (n >= 7 && c === SC.c && i % 3 === 0) px[2] = HC(i, T * 0.5);
      if (n >= 8 && c === SC.E && i % 2) px[2] = HC(50 + i, T);
    });
  }
  if (flare > 0)
    out.forEach((px, i) => {
      if (px[2] === SC.h || px[2] === SC.c) px[2] = mixc(px[2], HC(i, T * 2), flare);
    });
  if (ch.glide && !spin) {
    for (let k = 0; k < 7; k++) {
      out.push([face > 0 ? 3 - k + 2 : SW - 1 - (3 - k + 2), 13 + k, k % 2 ? colour('c') : colour('h')]);
      out.push([face > 0 ? 2 - k + 1 : SW - 1 - (2 - k + 1), 14 + k, colour('h')]);
    }
    for (let k = 0; k < 5; k++)
      out.push([face > 0 ? 18 + k : SW - 1 - (18 + k), 13 + k, k % 2 ? colour('c') : colour('h')]);
  }
  if (spin) {
    const cx = face > 0 ? 12 : 11;
    const cy = 19;
    for (let i = 0; i < 10; i++) {
      const a = spin * 14 + (i * TAU) / 10;
      out.push([Math.round(cx + Math.cos(a) * 9), Math.round(cy + Math.sin(a) * 5), i % 3 ? colour('T') : colour('U')]);
    }
  }
  return out;
};

export const drawChar = (g: G2, play: Play, H: number) => {
  const ch = play.runner;
  if (ch.hidden) return;
  const T = play.T;
  const fx = Math.round(ch.x);
  const fy = Math.round(ch.y);
  const air = ch.air > 0;
  const fr = !air && Math.abs(ch.vx) > 8 ? 1 + (Math.floor(ch.walk * 7) % 2) : 0;
  const bob = fr === 1 ? -1 : 0;
  const px = sprPx(play, fr, ch.face, air, Math.max(ch.spin, 0), play.level.flare ?? 0);
  const ox = fx - Math.floor(SW / 2);
  const oy = fy - SH + bob;
  const tp = play.tp;
  if (!tp) {
    g.fillStyle = rgba(Vb[0], 0.5);
    g.fillRect(fx - 6, fy, 12, 1);
    for (const [x, y, c] of px) {
      g.fillStyle = c;
      g.fillRect(ox + x, oy + y, 1, 1);
    }
    return;
  }
  const k = tp.rev ? 1 - clamp(tp.t / tp.dur) : clamp(tp.t / tp.dur);
  const rows = Math.floor(SH * eo(clamp(k * 1.35)));
  const solid = eo(clamp((k - 0.55) / 0.4));
  const r = rng(Math.floor(T * 40));
  const glow = tp.final ? Vb[11] : RUN.glow;
  const acc = tp.final ? Vb[10] : RUN.acc;
  const column = 1 - eo(clamp((k - 0.4) / 0.6));
  if (column > 0) {
    g.fillStyle = rgba(glow, 0.95 * column);
    g.fillRect(fx, fy - H * 3, 1, H * 3);
    g.fillStyle = rgba(Vb[11], 0.35 * column);
    g.fillRect(fx - 2, fy - H * 3, 5, H * 3);
    g.fillStyle = rgba(acc, 0.18 * column);
    g.fillRect(fx - 5, fy - H * 3, 11, H * 3);
  }
  const rr = 4 + eo(k) * 20;
  const ra = 1 - eo(k);
  if (ra > 0) {
    g.fillStyle = rgba(glow, 0.8 * ra);
    for (let a = 0; a < TAU; a += 0.25)
      g.fillRect(Math.round(fx + Math.cos(a) * rr), Math.round(fy + Math.sin(a) * rr * 0.3), 1, 1);
  }
  for (const [x, y, c] of px) {
    if (y >= rows) continue;
    const edge = y >= rows - 2;
    if (!edge && solid < 1 && y % 2 && r() < 0.5 * (1 - solid)) continue;
    const jit = solid < 1 && r() < 0.06 * (1 - solid) ? Math.round((r() - 0.5) * 6) : 0;
    g.fillStyle =
      edge && solid < 1 ? glow : c === SC.o ? c : solid < 1 ? mixc(c, glow, (tp.final ? 0.9 : 0.4) * (1 - solid)) : c;
    g.fillRect(ox + x + jit, oy + y, 1, 1);
  }
  if (rows < SH) {
    g.fillStyle = glow;
    g.fillRect(ox - 3, oy + rows, SW + 6, 1);
  }
  for (let i = 0; i < 10; i++) {
    const p = (T * 0.6 + i * 0.137) % 1;
    const a = (i * TAU) / 10 + T * 2;
    const x = fx + Math.cos(a) * (8 + p * 8);
    const y = fy - p * SH * 1.3;
    if (r() < 0.6) continue;
    g.fillStyle = rgba(i % 3 ? glow : Vb[11], 0.8 * (1 - p) * (1 - k));
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  if (k > 0.85 && !tp.g) {
    tp.g = true;
    glitch(play, 3);
  }
  if (k >= 1) {
    g.fillStyle = rgba(Vb[0], 0.5);
    g.fillRect(fx - 6, fy, 12, 1);
  }
};

export const atmTeleport = (frame: Frame<Play>) => {
  const { play, cx, cy, X, W } = frame;
  const tp = play.tp;
  if (!tp) return;
  const k = tp.rev ? 1 - clamp(tp.t / tp.dur) : clamp(tp.t / tp.dur);
  const column = 1 - eo(clamp((k - 0.4) / 0.6));
  const x = Math.round(play.runner.x) - cx;
  const y = Math.round(play.runner.y) - cy;
  const glow = tp.final ? Vb[11] : RUN.glow;
  const acc = tp.final ? Vb[10] : RUN.acc;
  X.globalCompositeOperation = 'lighter';
  if (column > 0) {
    beam(frame, x, 0, y, W * (tp.final ? 0.09 : 0.05), acc, 0.18 * column);
    beam(frame, x, 0, y, W * 0.015, glow, 0.3 * column);
  }
  soft(frame, x, y - SH / 2, W * 0.08, acc, 0.22 * (1 - eo(k)));
  soft(frame, x, y, W * 0.05, glow, 0.3 * Math.sin(k * Math.PI));
  X.globalCompositeOperation = 'source-over';
};

export const visorLight = (frame: Frame<Play>) => {
  const { play, cx, cy, X, W, T } = frame;
  const ch = play.runner;
  const [vx0, vy0] = visorOrigin(ch);
  const lx = vx0 - cx;
  const ly = vy0 - cy;
  const flicker = 0.92 + 0.08 * Math.sin(T * 13) * Math.sin(T * 5.1);
  const stage = visorStage(play);
  const reach = RANGE[stage];
  const half = 7 + reach * (0.42 + stage * 0.08);
  const gradient = X.createLinearGradient(lx, ly, lx + ch.face * reach, ly);
  gradient.addColorStop(0, rgba(RUN.glow, 0.22 * flicker));
  gradient.addColorStop(0.35, rgba(RUN.acc, 0.08 * flicker));
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  for (const [hm, am] of [
    [1.35, 0.35],
    [1, 1],
  ] as const) {
    const hh = half * hm;
    X.save();
    X.globalAlpha = am;
    X.beginPath();
    X.moveTo(lx, ly - 2);
    X.lineTo(lx + ch.face * reach, ly - hh);
    X.lineTo(lx + ch.face * reach, ly + hh);
    X.lineTo(lx, ly + 2);
    X.closePath();
    X.clip();
    X.fillStyle = gradient;
    X.fillRect(Math.min(lx, lx + ch.face * reach), ly - hh, reach, hh * 2);
    X.restore();
  }
  glowAt(frame, lx, ly, 5, RUN.glow, 0.55 * flicker);
  glowAt(frame, Math.round(ch.x) - cx - ch.face * 2, Math.round(ch.y) - cy - 1, 7, RUN.acc, 0.18 * flicker);
  const collectible = play.level.geometry.collectible;
  if (collectible && !collectible.got)
    glowAt(
      frame,
      Math.round(collectible.x) - cx,
      Math.round(collectible.y) - cy,
      Math.round(W * 0.03),
      HC(4, T),
      (0.3 + 0.08 * Math.sin(T * 3)) * eo(collectible.seen),
    );
};

export const drawArt = (g: G2, play: Play) => {
  const collectible = play.level.geometry.collectible;
  if (!collectible || collectible.got) return;
  const T = play.T;
  const seen = eo(collectible.seen);
  const bob = Math.sin(T * 2.2 + collectible.x) * 1.5;
  const ax = Math.round(collectible.x);
  const ay = Math.round(collectible.y + bob);
  const cells = glyph(collectible.seed);
  for (let k = 0; k < 3; k++) {
    const w = 10 - k * 3;
    rect(g, ax - w / 2, collectible.ledgeY - 1 - k * 2, w, 2, k === 2 ? Vb[7] : Vb[4]);
    rect(g, ax - w / 2, collectible.ledgeY - 1 - k * 2, w, 1, Vb[8]);
  }
  g.fillStyle = rgba(HC(6, T * 0.5), 0.12 + 0.1 * seen);
  g.fillRect(ax - 6, collectible.ledgeY - 6 - 22, 12, 22);
  g.fillStyle = rgba(HC(10, T * 0.5), 0.25);
  for (let y = collectible.ledgeY - 6; y > collectible.ledgeY - 28; y -= 3)
    if (bay(ax, y + Math.floor(T * 6)) < 0.5) g.fillRect(ax - 1, y, 2, 1);
  for (let r = 0; r < 7; r++)
    for (let q = 0; q < 7; q++)
      if (cells[r * 7 + q]) {
        g.fillStyle = HC(r + q, T);
        g.fillRect(ax - 7 + q * 2, ay - 7 + r * 2, 2, 2);
      }
  rect(g, ax - 8, ay - 8, 16, 1, rgba(Vb[11], 0.25));
  rect(g, ax - 8, ay + 7, 16, 1, rgba(Vb[0], 0.35));
  for (let i = 0; i < 8; i++) {
    const a = T * 1.6 + (i * TAU) / 8;
    rect(g, ax + Math.cos(a) * 11, ay + Math.sin(a) * 4.5, 1, 1, i % 2 ? HC(i * 3, T) : Vb[11]);
  }
  const my = ay - 15 + Math.round(Math.sin(T * 3) * 1.5);
  rect(g, ax - 1, my, 3, 1, Vb[11]);
  rect(g, ax, my - 1, 1, 1, Vb[11]);
  rect(g, ax - 2, my + 1, 5, 1, rgba(Vb[11], 0.5));
  rect(g, ax, my + 2, 1, 1, rgba(Vb[11], 0.5));
};

export const drawPickup = (g: G2, play: Play) => {
  const pb = play.pb;
  if (!pb) return;
  const T = play.T;
  const u = clamp(pb.t / 0.5);
  const cells = glyph(pb.seed);
  const fx = Math.round(play.runner.x);
  const fy = Math.round(play.runner.y) - SH - 6;
  const x = Math.round(lerp(pb.x, fx, eo(u)));
  const y = Math.round(lerp(pb.y, fy, eo(u)));
  for (let r = 0; r < 7; r++)
    for (let q = 0; q < 7; q++)
      if (cells[r * 7 + q]) {
        const sc = u > 0.8 ? 1 : 2;
        g.fillStyle = HC(r + q, T * 2);
        g.fillRect(x - (7 * sc) / 2 + q * sc, y - (7 * sc) / 2 + r * sc, sc, sc);
      }
  const rr = eo(u) * 34;
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24;
    rect(g, fx + Math.cos(a) * rr, fy + Math.sin(a) * rr * 0.6, 1, 1, rgba(i % 3 ? HC(i * 2, T) : Vb[11], 1 - u));
  }
  if (u > 0.5)
    duoDraw(g, pb.name, fx - duoW(pb.name, 5) / 2, fy - 26, 5, rgba(Vb[11], Math.min(1, (u - 0.5) * 3)), 0.14);
};

export const padLights = (g: G2, play: Play) => {
  const { padRun: run, padOff, pad } = play.level.geometry;
  if (!run || padOff) return;
  const T = play.T;
  const n = Math.floor((run.x1 - run.x0) / 22);
  const col = HC(2, T);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(run.x0 + i * 22);
    const ph = (T * 2.2 - i * 0.55) % (Math.PI * 2);
    const a = 0.35 + 0.65 * Math.max(0, Math.sin(ph));
    rect(g, x, run.y - 1, 2, 1, mixc(Vb[4], col, a));
    if (a > 0.6) rect(g, x, run.y - 2, 2, 1, rgba(col, (a - 0.6) * 1.5));
  }
  const k = 0.6 + 0.4 * Math.sin(T * 1.6);
  rect(g, pad.x + 2, pad.y + 1, pad.w - 4, 1, mixc(Vb[4], col, k));
  for (let q = 0; q < 4; q++) rect(g, pad.x + 2 + q * Math.round((pad.w - 4) / 3), pad.y + 1, 1, 1, HC(q * 4, T));
};

export const padGlow = (frame: Frame<Play>) => {
  const { play, cx, cy, X, W, H, T } = frame;
  const { pad, padRun: run, padOff } = play.level.geometry;
  if (padOff) return;
  const x = pad.x + pad.w / 2 - cx;
  const y = pad.y - cy;
  const col = HC(6, T * 0.5);
  const k = 0.75 + 0.25 * Math.sin(T * 1.6);
  X.save();
  X.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const h = H * 0.12 * (i + 1);
    X.fillStyle = rgba(col, 0.06 * k * (1 - i * 0.22));
    X.fillRect(Math.round(x - pad.w * 0.4 - i * 2), Math.round(y - h), Math.round(pad.w * 0.8 + i * 4), Math.round(h));
  }
  soft(frame, x, y - 4, W * 0.05, col, 0.2 * k);
  soft(frame, x, y - H * 0.08, W * 0.04, col, 0.08 * k);
  if (run) {
    const n = Math.floor((run.x1 - run.x0) / 22);
    for (let i = 0; i <= n; i++) {
      const lx = Math.round(run.x0 + i * 22) - cx;
      const a = Math.max(0, Math.sin((T * 2.2 - i * 0.55) % (Math.PI * 2)));
      if (a > 0.3) glowAt(frame, lx + 1, run.y - cy - 1, 6, col, 0.3 * a);
    }
  }
  X.restore();
};

export const drawFlag = (g: G2, x: number, y: number, raised: number, T: number) => {
  const f = eo(raised);
  if (f <= 0) return;
  const fh = Math.round(34 * f);
  rect(g, x, y - fh, 2, fh, Vb[11]);
  if (f > 0.6) {
    const w = Math.round((14 * (f - 0.6)) / 0.4);
    const wave = Math.round(Math.sin(T * 6) * 1.5);
    rect(g, x + 2, y - fh, w, 8, RUN.acc);
    rect(g, x + 2 + w - 3, y - fh + wave + 2, 3, 4, RUN.acc);
    rect(g, x + 2, y - fh + 1, w - 2, 2, RUN.glow);
  }
  const r = rng(Math.floor(T * 12));
  if (raised < 1)
    for (let k = 0; k < 10; k++) rect(g, x + (r() - 0.5) * 30, y - r() * 40, 1, 1, r() < 0.5 ? RUN.glow : DAWN.b);
};
