import { rng } from '~/shared/seededRandom';
import { SH, SW } from '../../index/game/engine';
import { bay } from '../../index/game/kitDither';
import { AMB, B, clamp, HC, type Hex, rgba, Vb } from '../../index/game/kitPalette';
import { type Cell, cellsOf, collarOrder, litCount, pose } from '../../index/game/runner';
import { RUNNER_PALETTE } from '../../index/game/runnerFrames';
import {
  type Beam,
  type Box,
  type Bug,
  type BugKind,
  beamBox,
  bugBox,
  type Dot,
  dotReach,
  H,
  LEDGES,
  type Runner,
  runnerBox,
  W,
  type Warning,
  type World,
} from './world';

type G = CanvasRenderingContext2D;

const BUG_COLOURS: Readonly<Record<string, Hex>> = {
  o: Vb[0],
  R: B.r500,
  r: B.r600,
  k: Vb[0],
  h: B.v900,
  e: B.bone,
  a: B.r300,
  l: Vb[0],
  P: B.v300,
  p: B.v500,
  q: B.v800,
  g: B.bone,
};

const MUZZLE = { idle: B.plum, charged: B.r300, flash: B.bone } as const;
const BEAM = B.r300;
const DOT = { glow: AMB.a, rim: AMB.c, body: AMB.a, core: AMB.b, shine: B.bone } as const;

const BUG_ART: Readonly<Record<BugKind, { rows: readonly string[]; legs: readonly string[] }>> = {
  crawler: {
    rows: [
      '............a...',
      '.....oooooo..a..',
      '...ooRRrrrroo.a.',
      '..oRRrrkrrrrrohh',
      '.oRrrrrrrrkrrohe',
      '.orrkrrrrrrrrohh',
      '..oooooooooooo..',
    ],
    legs: ['..l.l..l.l..l...', '...l.l..l.l..l..'],
  },
  shooter: {
    rows: [
      '.....oooooo.....',
      '...ooPPpppoo....',
      '..oPPppqpppoo...',
      '.oPpppppppppohhh',
      '.opqpppppqppohgG',
      '.oppppppppppohhh',
      '..oooooooooooo..',
    ],
    legs: ['..l..l...l..l...', '...l..l...l..l..'],
  },
};

const ART_W = 16;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colour: string;
  falls: boolean;
}

interface Floater {
  x: number;
  y: number;
  life: number;
  text: string;
}

export interface Effects {
  random: () => number;
  particles: Particle[];
  floaters: Floater[];
  shake: number;
}

export const createEffects = (seed: number): Effects => ({
  random: rng(seed ^ 0x5eed),
  particles: [],
  floaters: [],
  shake: 0,
});

const spread = (fx: Effects, size: number) => (fx.random() * 2 - 1) * size;

const runnerCells = (ch: Runner, T: number) => cellsOf(pose({ ...ch, air: ch.air ? 1 : 0 }, T));

const bugPixels = (kind: BugKind, legs = 0) => {
  const art = BUG_ART[kind];
  return [...art.rows, art.legs[legs] ?? ''];
};

const burst = (fx: Effects, pixels: readonly { x: number; y: number; colour: string }[], speed: number) => {
  for (const { x, y, colour } of pixels)
    fx.particles.push({
      x,
      y,
      vx: spread(fx, speed),
      vy: -20 - fx.random() * speed * 1.6,
      life: 0.4 + fx.random() * 0.5,
      colour,
      falls: true,
    });
};

const squashBurst = (fx: Effects, bug: Bug) => {
  const pixels = bugPixels(bug.kind).flatMap((row, y) =>
    [...row].flatMap((k, x) =>
      k === '.' ? [] : [{ x: bug.x - 8 + x, y: bug.y - 8 + y, colour: BUG_COLOURS[k] ?? MUZZLE.charged }],
    ),
  );
  burst(fx, pixels, 60);
};

const runnerBurst = (fx: Effects, ch: Runner, T: number) => {
  const ox = Math.round(ch.x) - SW / 2;
  const oy = Math.round(ch.y) - SH;
  const pixels = runnerCells(ch, T).map((c) => ({
    x: ox + (ch.face > 0 ? c.x : SW - 1 - c.x),
    y: oy + c.y,
    colour: RUNNER_PALETTE[c.k] ?? Vb[0],
  }));
  burst(fx, pixels, 70);
};

export const react = (fx: Effects, world: World, reduced: boolean) => {
  for (const event of world.events) {
    if (event.kind === 'dot') {
      fx.floaters.push({ x: event.x, y: event.y - 6, life: 0.7, text: `+${event.points}` });
      if (!reduced)
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          fx.particles.push({
            x: event.x,
            y: event.y,
            vx: Math.cos(a) * 60,
            vy: Math.sin(a) * 60,
            life: 0.25,
            colour: DOT.core,
            falls: false,
          });
        }
    } else if (event.kind === 'squash') {
      fx.floaters.push({ x: event.bug.x, y: event.bug.y - 12, life: 0.8, text: `+${event.points}` });
      if (!reduced) {
        squashBurst(fx, event.bug);
        fx.shake = Math.max(fx.shake, 0.08);
      }
    } else if (event.kind === 'double-jump') {
      if (!reduced)
        for (let i = 0; i < 6; i++)
          fx.particles.push({
            x: event.x + spread(fx, 4),
            y: event.y,
            vx: spread(fx, 30),
            vy: -4 - fx.random() * 16,
            life: 0.2 + fx.random() * 0.2,
            colour: rgba(Vb[11], 0.5),
            falls: false,
          });
    } else if (!reduced) {
      runnerBurst(fx, world.runner, world.T);
      fx.shake = 0.25;
    }
  }
  world.events.length = 0;
};

export const stepEffects = (fx: Effects, dt: number) => {
  for (const p of fx.particles) {
    p.life -= dt;
    if (p.falls) p.vy += 300 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  for (const f of fx.floaters) {
    f.life -= dt;
    f.y -= 18 * dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.life > 0);
  fx.shake = Math.max(0, fx.shake - dt);
};

const SKY: readonly [y: number, colour: Hex][] = [
  [0, Vb[3]],
  [90, Vb[2]],
  [170, Vb[1]],
  [220, Vb[0]],
];

const SKYLINE: readonly [x: number, h: number, w: number][] = [
  [8, 70, 34],
  [52, 40, 22],
  [86, 100, 30],
  [300, 60, 26],
  [334, 110, 40],
  [376, 50, 24],
  [190, 140, 20],
  [226, 120, 16],
];

const paintBackdrop = (g: G) => {
  for (let y = 0; y < H; y++) {
    const i = clamp(
      SKY.findLastIndex(([top]) => y >= top),
      0,
      SKY.length - 2,
    );
    const [y0, c0] = SKY[i] ?? SKY[0] ?? [0, Vb[0]];
    const [y1, c1] = SKY[i + 1] ?? [y0 + 1, c0];
    const t = clamp((y - y0) / (y1 - y0));
    for (let x = 0; x < W; x++) {
      g.fillStyle = t > bay(x, y) ? c1 : c0;
      g.fillRect(x, y, 1, 1);
    }
  }
  const random = rng(2026);
  for (const [x, h, w] of SKYLINE) {
    g.fillStyle = Vb[1];
    g.fillRect(x, 220 - h, w, h);
    g.fillStyle = Vb[2];
    for (let wy = 220 - h + 6; wy < 214; wy += 8)
      for (let wx = x + 4; wx < x + w - 3; wx += 6) if (random() > 0.7) g.fillRect(wx, wy, 2, 2);
  }
  for (let i = 0; i < 46; i++) {
    g.fillStyle = rgba(Vb[11], random() > 0.8 ? 0.7 : 0.28);
    g.fillRect(Math.floor(random() * W), Math.floor(random() * 130), 1, 1);
  }
  for (const p of LEDGES) {
    if (p.ground) {
      g.fillStyle = Vb[1];
      g.fillRect(p.x, p.y, p.w, H - p.y);
      g.fillStyle = Vb[8];
      g.fillRect(p.x, p.y, p.w, 1);
      g.fillStyle = Vb[5];
      g.fillRect(p.x, p.y + 1, p.w, 1);
      g.fillStyle = Vb[2];
      for (let x = 4; x < W; x += 12) g.fillRect(x, p.y + 4, 6, 1);
      g.fillStyle = Vb[0];
      for (let x = 10; x < W; x += 12) g.fillRect(x, p.y + 10, 6, 1);
      continue;
    }
    g.fillStyle = rgba(Vb[0], 0.55);
    g.fillRect(p.x + 2, p.y + 7, p.w, 3);
    g.fillStyle = Vb[3];
    g.fillRect(p.x, p.y, p.w, 7);
    g.fillStyle = Vb[8];
    g.fillRect(p.x, p.y, p.w, 1);
    g.fillStyle = Vb[5];
    g.fillRect(p.x, p.y + 1, p.w, 1);
    g.fillStyle = Vb[1];
    g.fillRect(p.x, p.y + 6, p.w, 1);
    g.fillRect(p.x, p.y, 1, 7);
    g.fillRect(p.x + p.w - 1, p.y, 1, 7);
    g.fillStyle = Vb[6];
    for (let x = p.x + 4; x < p.x + p.w - 2; x += 8) g.fillRect(x, p.y + 3, 2, 1);
  }
};

let backdrop: HTMLCanvasElement | undefined;

const backdropOf = () => {
  if (backdrop) return backdrop;
  backdrop = document.createElement('canvas');
  backdrop.width = W;
  backdrop.height = H;
  const g = backdrop.getContext('2d');
  if (g) paintBackdrop(g);
  return backdrop;
};

const drawRunner = (g: G, world: World, dx: number) => {
  const ch = world.runner;
  const cells = runnerCells(ch, world.T);
  const collar = collarOrder(cells);
  const lit = new Map<Cell, Hex>();
  const count = litCount(cells, world.dotsTaken);
  for (let i = 0; i < count; i++) {
    const cell = collar[i];
    if (cell) lit.set(cell, HC(i * 3, world.T));
  }
  const ox = Math.round(ch.x) - SW / 2 + dx;
  const oy = Math.round(ch.y) - SH;
  if (!ch.air) {
    g.fillStyle = rgba(Vb[0], 0.5);
    g.fillRect(ox + 6, Math.round(ch.y), 12, 1);
  }
  for (const c of cells) {
    g.fillStyle = lit.get(c) ?? RUNNER_PALETTE[c.k] ?? Vb[0];
    g.fillRect(ox + (ch.face > 0 ? c.x : SW - 1 - c.x), oy + c.y, 1, 1);
  }
  if (ch.glide) {
    g.fillStyle = rgba(B.v300, 0.5);
    for (let i = 0; i < 3; i++) g.fillRect(ox + (ch.face > 0 ? -2 - i * 3 : SW + i * 3), oy + 18 + i, 2, 1);
  }
};

const drawBug = (g: G, b: Bug, T: number, reduced: boolean) => {
  const rows = bugPixels(b.kind, Math.floor(b.walk * 10) % 2);
  const ox = Math.round(b.x) - ART_W / 2;
  const oy = Math.round(b.y) - rows.length;
  const flash = b.charge > 0 && Math.floor(T * 20) % 2 === 0;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const k = row[x] ?? '.';
      if (k === '.') continue;
      g.fillStyle =
        k === 'G' ? (b.charge > 0 ? (flash ? MUZZLE.flash : MUZZLE.charged) : MUZZLE.idle) : (BUG_COLOURS[k] ?? Vb[0]);
      g.fillRect(ox + (b.face > 0 ? x : ART_W - 1 - x), oy + y, 1, 1);
    }
  });
  if (b.charge > 0 && !reduced) {
    g.fillStyle = rgba(MUZZLE.charged, 0.35);
    g.fillRect(Math.round(b.x) + b.face * 8 - 1, Math.round(b.y) - 5, 3, 3);
  }
};

const drawDot = (g: G, d: Dot, reduced: boolean) => {
  if (d.life < 2 && Math.floor(d.life * 8) % 2 === 0) return;
  const x = d.x;
  const y = d.y + (reduced ? 0 : Math.round(Math.sin(d.age * 4) * 1.5));
  g.fillStyle = rgba(DOT.glow, 0.18);
  g.fillRect(x - 4, y - 4, 9, 9);
  g.fillStyle = DOT.rim;
  g.fillRect(x - 2, y - 3, 5, 7);
  g.fillRect(x - 3, y - 2, 7, 5);
  g.fillStyle = DOT.body;
  g.fillRect(x - 1, y - 2, 3, 5);
  g.fillRect(x - 2, y - 1, 5, 3);
  g.fillStyle = DOT.shine;
  g.fillRect(x - 1, y - 1, 2, 2);
};

const WARNING: Readonly<Record<BugKind, Hex>> = { crawler: B.r500, shooter: B.v300 };

const drawWarning = (g: G, m: Warning, reduced: boolean) => {
  g.fillStyle = WARNING[m.kind];
  if (reduced || Math.floor(m.t * 10) % 2 === 0) {
    g.fillRect(m.x - 3, 2, 7, 1);
    g.fillRect(m.x - 2, 3, 5, 1);
    g.fillRect(m.x - 1, 4, 3, 1);
    g.fillRect(m.x, 5, 1, 1);
  }
  g.fillStyle = rgba(Vb[11], 0.12);
  for (let y = 8; y < 40; y += 4) g.fillRect(m.x, y, 1, 2);
};

const drawBeam = (g: G, m: Beam) => {
  const x = Math.round(m.x);
  const y = Math.round(m.y);
  g.fillStyle = rgba(BEAM, 0.45);
  g.fillRect(x - 2 - Math.sign(m.vx) * 5, y, 5, 1);
  g.fillStyle = BEAM;
  g.fillRect(x - 2, y, 5, 1);
};

const outline = (g: G, b: Box) => g.strokeRect(b.l + 0.5, b.t + 0.5, b.r - b.l - 1, b.b - b.t - 1);

const drawHitboxes = (g: G, world: World) => {
  g.lineWidth = 1;
  g.strokeStyle = B.mint;
  outline(g, runnerBox(world.runner));
  for (const b of world.bugs) outline(g, bugBox(b));
  for (const m of world.beams) outline(g, beamBox(m));
  g.strokeStyle = B.gold;
  for (const d of world.dots)
    outline(g, { l: d.x - dotReach.x, r: d.x + dotReach.x, t: d.y - dotReach.y, b: d.y + dotReach.y });
};

export interface Look {
  reduced: boolean;
  hitboxes: boolean;
  runner: boolean;
}

export const drawWorld = (g: G, world: World, fx: Effects, look: Look) => {
  const shaking = fx.shake > 0 && !look.reduced;
  g.setTransform(1, 0, 0, 1, shaking ? Math.round(spread(fx, 2)) : 0, shaking ? Math.round(spread(fx, 1)) : 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(backdropOf(), 0, 0);
  for (const d of world.dots) drawDot(g, d, look.reduced);
  for (const m of world.warnings) drawWarning(g, m, look.reduced);
  for (const b of world.bugs) drawBug(g, b, world.T, look.reduced);
  for (const m of world.beams) drawBeam(g, m);
  if (look.runner) {
    drawRunner(g, world, 0);
    const x = world.runner.x;
    if (x < 14) drawRunner(g, world, W);
    else if (x > W - 14) drawRunner(g, world, -W);
  }
  for (const p of fx.particles) {
    g.globalAlpha = clamp(p.life * 3);
    g.fillStyle = p.colour;
    g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  g.globalAlpha = 1;
  g.font = '7px "GitLab Mono", monospace';
  g.textAlign = 'center';
  for (const f of fx.floaters) {
    g.fillStyle = rgba(AMB.b, clamp(f.life * 2));
    g.fillText(f.text, Math.round(f.x), Math.round(f.y));
  }
  if (look.hitboxes) drawHitboxes(g, world);
  g.setTransform(1, 0, 0, 1, 0, 0);
};

export type Icon = BugKind | 'dot';

export const ICON = { w: ART_W, h: 10 } as const;

export const drawIcon = (g: G, icon: Icon) => {
  g.clearRect(0, 0, ICON.w, ICON.h);
  if (icon === 'dot') {
    g.fillStyle = DOT.body;
    g.fillRect(7, 3, 3, 5);
    g.fillRect(6, 4, 5, 3);
    g.fillStyle = DOT.shine;
    g.fillRect(8, 4, 1, 2);
    return;
  }
  bugPixels(icon).forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const k = row[x] ?? '.';
      if (k === '.') continue;
      g.fillStyle = k === 'G' ? MUZZLE.charged : (BUG_COLOURS[k] ?? Vb[0]);
      g.fillRect(x, y + 1, 1, 1);
    }
  });
};
