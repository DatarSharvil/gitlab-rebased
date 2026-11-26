import { rng } from '~/shared/seededRandom';
import { beam, glowAt, moteAlpha, soft } from './atmosphere';
import { collected, glitch, type Play, padCharge, RANGE, type Runner, SH, SPRINT, SW, visorStage } from './engine';
import { bay } from './kitDither';
import { clamp, DAWN, eo, HC, heatAt, lerp, mixc, ORANGE, rgba, TAU, Vb } from './kitPalette';
import type { Frame } from './level';
import { type G2, rect } from './paint';
import { duoDraw, duoW, glyph } from './pixelType';
import { RUNNER_FRAMES, RUNNER_PALETTE } from './runnerFrames';

// Scarf in builder brand purple 700, shaded down the ramp through 800, 900 and 950.
const SCARF_INK = { C: '#5b46b8', c: '#483698', r: '#362676', R: '#291a5c' };

export const SC: Readonly<Record<string, string>> = { ...RUNNER_PALETTE, ...SCARF_INK, O: ORANGE };

const RUN = { acc: ORANGE, glow: '#ffd27a' } as const;

export const RUNNER_GLOW = RUN.glow;

export const IDLE_MS = 220;
export const RUN_MS = 90;
export const GLIDE_MS = 180;
export const SPIN_S = 0.5;
const AIR_TURN = 60;

export const LENS = new Set(['V']);
export const SCARF = new Set(['C', 'c']);
export const TAIL = new Set(['T', 'U', 'u', 'x', 'X', 'Q', 'Y']);
export const FLARED = new Set(['C', 'c', 'r', 'R', 'B', 'b']);
const SPARKLE = [RUN.glow, ORANGE] as const;
const STREAK = [RUNNER_PALETTE.i ?? '#f1e6ff', RUNNER_PALETTE.L ?? '#fdb48e'] as const;
const STREAK_ROWS = [0.3, 0.52, 0.76] as const;
const DUST = [Vb[10], Vb[8], Vb[6]] as const;
const PUFF = [RUNNER_PALETTE.i ?? '#f1e6ff', RUNNER_PALETTE.l ?? '#c9b4ea'] as const;

export type Pose = { set: keyof typeof RUNNER_FRAMES; i: number };

type Px = [x: number, y: number, col: string];

type Motion = Pick<Runner, 'air' | 'vx' | 'vy' | 'walk' | 'land' | 'glide'> & Partial<Pick<Runner, 'spin'>>;

export const pose = (ch: Motion, T: number): Pose => {
  const spins = RUNNER_FRAMES.spin.length;
  const spin = ch.spin ?? 0;
  if (spin > 0) return { set: 'spin', i: Math.min(spins - 1, Math.floor((spin / SPIN_S) * spins)) };
  if (ch.glide) return { set: 'glide', i: Math.floor((T * 1000) / GLIDE_MS) % RUNNER_FRAMES.glide.length };
  if (ch.air) return { set: ch.vy < -AIR_TURN ? 'rise' : ch.vy > AIR_TURN ? 'fall' : 'top', i: 0 };
  if (ch.land > 0) return { set: 'land', i: 0 };
  if (Math.abs(ch.vx) > 8) return { set: 'run', i: Math.floor((ch.walk * 1000) / RUN_MS) % RUNNER_FRAMES.run.length };
  return { set: 'idle', i: Math.floor((T * 1000) / IDLE_MS) % RUNNER_FRAMES.idle.length };
};

export interface Cell {
  x: number;
  y: number;
  k: string;
}

const CELLS = new Map<string, Cell[]>();

export const cellsOf = ({ set, i }: Pose): Cell[] => {
  const key = `${set}:${i}`;
  const cached = CELLS.get(key);
  if (cached) return cached;
  const frame = RUNNER_FRAMES[set][i] ?? RUNNER_FRAMES.idle[0];
  const out: Cell[] = [];
  frame.rows.forEach((row, r) => {
    for (let q = 0; q < row.length; q++) {
      const k = row[q] ?? '.';
      if (k !== '.') out.push({ x: q, y: frame.top + r, k });
    }
  });
  CELLS.set(key, out);
  return out;
};

export const scarfOrder = (cells: Cell[]) =>
  cells.filter((c) => SCARF.has(c.k)).sort((a, b) => (a.k === b.k ? a.y - b.y || a.x - b.x : a.k === 'C' ? -1 : 1));

export const litCount = (cells: Cell[], n: number) =>
  Math.round((scarfOrder(cells).length * Math.min(Math.max(n, 0), 8)) / 8);

export const sprPx = (play: Play, face: number, spin: number, flare = 0): Px[] => {
  const ch = play.runner;
  const T = play.T;
  const cells = cellsOf(pose(ch, T));
  const flip = (x: number) => (face > 0 ? x : SW - 1 - x);
  const lit = new Map<Cell, string>();
  const scarf = scarfOrder(cells);
  const count = litCount(cells, collected(play));
  for (let i = 0; i < count; i++) {
    const cell = scarf[i];
    if (cell) lit.set(cell, heatAt(i * 3, T));
  }
  const out: Px[] = [];
  cells.forEach((cell, i) => {
    let col = lit.get(cell) ?? SC[cell.k] ?? '#000000';
    if (flare > 0 && FLARED.has(cell.k)) col = mixc(col, heatAt(i, T * 2), flare);
    out.push([flip(cell.x), cell.y, col]);
  });
  if (ch.glide && !spin) {
    const tail = cells.filter((c) => TAIL.has(c.k));
    const ax = Math.min(...tail.map((c) => c.x));
    const ay = Math.round(tail.reduce((sum, c) => sum + c.y, 0) / Math.max(1, tail.length));
    for (let i = 0; i < 6; i++) {
      const p = (T * 1.5 + i / 6) % 1;
      if (p > 0.6 && (i + Math.floor(T * 10)) % 2) continue;
      const x = ax - 1 - Math.floor(p * 12);
      const y = ay + Math.round(Math.sin(i * 1.7 + T * 4) * 1.5) + Math.floor(p * 2);
      out.push([flip(x), y, SPARKLE[i % 2] ?? SPARKLE[0]]);
    }
  }
  if (play.sped > SPRINT && !ch.air) {
    STREAK_ROWS.forEach((row, i) => {
      const p = (T * 2.6 + i / 3) % 1;
      if (p > 0.7) return;
      const from = Math.round(SW / 2 - 14 - i * 2 - p * 9);
      const col = collected(play) > i * 3 ? heatAt(i * 5, T) : (STREAK[i % 2] ?? STREAK[0]);
      for (let n = 0; n < 2 + (i % 2) * 2; n++) out.push([flip(from - n), Math.round(SH * row), col]);
    });
  }
  const puff = spin / SPIN_S;
  if (spin && puff < 0.7) {
    const cx = face > 0 ? SW / 2 : SW / 2 - 1;
    const dots = 12;
    for (let i = 0; i < dots; i++) {
      if (puff > 0.4 && i % 2) continue;
      const a = (i * TAU) / dots;
      const x = Math.round(cx + Math.cos(a) * (4 + puff * 12));
      const y = Math.round(SH + 2 + puff * 6 + Math.sin(a) * (1 + puff * 2));
      out.push([x, y, PUFF[i % 2] ?? PUFF[0]]);
    }
  }
  return out;
};

export const drawChar = (g: G2, play: Play, H: number) => {
  const ch = play.runner;
  for (const d of play.dust) {
    const k = d.life / d.ttl;
    const size = k < 0.5 ? 2 : 1;
    g.fillStyle = d.lit ? heatAt(d.x, play.T) : (DUST[Math.min(2, Math.floor(k * 3))] ?? DUST[0]);
    g.fillRect(Math.round(d.x) - (size >> 1), Math.round(d.y) - size, size, size);
  }
  for (const m of play.sparks) {
    g.fillStyle = rgba(m.c, moteAlpha(m, play.T));
    g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
  }
  if (ch.hidden) return;
  const T = play.T;
  const fx = Math.round(ch.x);
  const fy = Math.round(ch.y);
  const px = sprPx(play, ch.face, Math.max(ch.spin, 0), play.level.flare ?? 0);
  const ox = fx - Math.floor(SW / 2);
  const oy = fy - SH;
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

const lensOf = (ch: Runner, T: number): [number, number] => {
  const lens = cellsOf(pose(ch, T)).filter((c) => LENS.has(c.k));
  const x = Math.max(...lens.map((c) => c.x));
  const y = lens.find((c) => c.x === x)?.y ?? 0;
  return [Math.round(ch.x) - Math.floor(SW / 2) + (ch.face > 0 ? x : SW - 1 - x), Math.round(ch.y) - SH + y];
};

export const visorLight = (frame: Frame<Play>) => {
  const { play, cx, cy, X, W, T } = frame;
  const ch = play.runner;
  if (ch.spin > 0) return;
  const [vx0, vy0] = lensOf(ch, T);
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
  const charge = padCharge(play);
  if (charge > 0) rect(g, pad.x + 2, pad.y + 1, Math.round((pad.w - 4) * charge), 1, Vb[11]);
  for (let q = 0; q < 4; q++) rect(g, pad.x + 2 + q * Math.round((pad.w - 4) / 3), pad.y + 1, 1, 1, HC(q * 4, T));
};

export const padGlow = (frame: Frame<Play>) => {
  const { play, cx, cy, X, W, H, T } = frame;
  const { pad, padRun: run, padOff } = play.level.geometry;
  if (padOff) return;
  const x = pad.x + pad.w / 2 - cx;
  const y = pad.y - cy;
  const col = HC(6, T * 0.5);
  const k = (0.75 + 0.25 * Math.sin(T * 1.6)) * (1 + padCharge(play));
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
