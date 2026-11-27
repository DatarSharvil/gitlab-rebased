// Ported from kit 2026-11-08: level 12, The canal (game.js 869-910), rebuilt around pipes that pour into it.
import { rng } from '~/shared/seededRandom';
import { formatFigure } from '../../../components/figureFormat';
import { nounOf } from '../../levelCopy';
import { CANAL_BRANCHES, type StoryLevel } from '../../storyLevels';
import { glowAt, mist, rays, soft } from '../atmosphere';
import { CANAL_SOUNDS, pipePitch } from '../canalSound';
import {
  type Declared,
  declared,
  glitch,
  type Landmark,
  type Level,
  landmark,
  type Play,
  pin,
  sound,
  toast,
} from '../engine';
import { contextOf, ditherV } from '../kitDither';
import { B, COLD, clamp, HC, type Hex, lerp, mixc, NIGHT_V, rgba, STONE, Vb } from '../kitPalette';
import type { Frame, Point } from '../level';
import { concrete, hazard, padDraw, slab } from '../materials';
import { type G2, rect } from '../paint';
import { digits, digitsWidth } from '../pixelType';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';
import { drawSplash, waterFall } from '../water';

interface Branch {
  x: number;
  w: number;
  changes: number;
  open: boolean;
  at: number;
  pour: number;
}

export interface CanalLevel extends Level {
  c0: number;
  c1: number;
  ceil: number;
  mouth: number;
  bed: number;
  ledge: { x: number; w: number; h: number };
  branches: Branch[];
  relaid: boolean;
  rise: number;
  flood: number;
  open: number;
  panel: number;
  drift: number;
  clock: number;
  counted: number;
  wcol: HTMLCanvasElement[];
  surface: (x: number) => number;
}

/** How much of the water's sound runs before any pipe has opened. */
const TRICKLE = 0.15;
const SEGMENTS = CANAL_BRANCHES + 1;
const GAPS = [34, 112, 60, 204, 124] as const;
const WALKS = [84, 92, 120, 110, 84] as const;
const LEVEL_WIDTH = 3.1;
const REACH = 14;
const MOUTH_CLEAR = 10;
const POUR = 2.2;
const RISE = 0.45;
const DRIFT = 46;
const SPACING = 26;
const FLOATS = 4;
const PUMPS_START = 0.9;
const BANK = 264;
const PANEL = { w: 80, h: 64, up: 98 };

const BENDS = 84;
const MAIN = 7;

type Fitting = 'wheel' | 'lever' | 'tee' | 'gauge';

interface Fit {
  segment: number;
  share: number;
  kind: Fitting;
  side?: 1 | -1;
}

interface Route {
  points: Point[];
  fits: Fit[];
}

const routeOf = (i: number, x: number, top: number, end: number): Route => {
  const run = end - top;
  const at = (share: number) => Math.round(top + run * share);
  const straight: Route = {
    points: [
      { x, y: top },
      { x, y: end },
    ],
    fits: [{ segment: 0, share: 0.6, kind: (['wheel', 'lever', 'tee', 'gauge'] as const)[i % 4] ?? 'wheel' }],
  };
  if (run < BENDS) return straight;
  const routes: Route[] = [
    {
      points: [
        { x: x - 22, y: top },
        { x: x - 22, y: at(0.3) },
        { x, y: at(0.3) + 22 },
        { x, y: end },
      ],
      fits: [
        { segment: 0, share: 0.6, kind: 'wheel' },
        { segment: 2, share: 0.6, kind: 'gauge', side: 1 },
      ],
    },
    {
      points: [
        { x, y: top },
        { x, y: at(0.45) - 18 },
        { x: x + 30, y: at(0.45) - 18 },
        { x: x + 30, y: at(0.45) + 18 },
        { x, y: at(0.45) + 18 },
        { x, y: end },
      ],
      fits: [
        { segment: 2, share: 0.5, kind: 'wheel' },
        { segment: 4, share: 0.6, kind: 'lever', side: -1 },
      ],
    },
    {
      points: [
        { x: x + 34, y: top },
        { x: x + 34, y: at(0.42) },
        { x, y: at(0.42) },
        { x, y: end },
      ],
      fits: [
        { segment: 0, share: 0.55, kind: 'tee', side: 1 },
        { segment: 2, share: 0.5, kind: 'wheel' },
      ],
    },
    {
      points: [
        { x: x + 18, y: top },
        { x: x + 18, y: at(0.16) },
        { x: x - 14, y: at(0.16) + 32 },
        { x: x - 14, y: at(0.62) },
        { x, y: at(0.62) + 14 },
        { x, y: end },
      ],
      fits: [
        { segment: 2, share: 0.5, kind: 'lever', side: -1 },
        { segment: 4, share: 0.5, kind: 'gauge', side: 1 },
      ],
    },
    {
      points: [
        { x, y: top },
        { x, y: at(0.5) - 22 },
        { x: x - 18, y: at(0.5) - 22 },
        { x: x - 28, y: at(0.5) - 12 },
        { x: x - 28, y: at(0.5) + 12 },
        { x: x - 18, y: at(0.5) + 22 },
        { x, y: at(0.5) + 22 },
        { x, y: end },
      ],
      fits: [
        { segment: 0, share: 0.55, kind: 'gauge', side: 1 },
        { segment: 3, share: 0.5, kind: 'wheel' },
      ],
    },
  ];
  return routes[i % routes.length] ?? straight;
};

const tube = (g: G2, route: readonly Point[], r: number, body: Hex, light: Hex, shade: Hex) => {
  const stamps: (Point & { r: number })[] = [];
  for (let k = 1; k < route.length; k++) {
    const from = route[k - 1] as Point;
    const to = route[k] as Point;
    const slanted = from.x !== to.x && from.y !== to.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
    for (let n = 0; n <= steps; n++)
      stamps.push({
        x: Math.round(lerp(from.x, to.x, n / steps)),
        y: Math.round(lerp(from.y, to.y, n / steps)),
        r: slanted ? Math.max(1, Math.round(r * 0.72)) : r,
      });
  }
  const dark = r > 4 ? 4 : 2;
  const lit = r > 4 ? 3 : 1;
  const inset = r > 4 ? 2 : 1;
  for (const at of stamps) rect(g, at.x - at.r - 1, at.y - at.r - 1, at.r * 2 + 2, at.r * 2 + 2, Vb[0]);
  for (const at of stamps) rect(g, at.x - at.r, at.y - at.r, at.r * 2, at.r * 2, body);
  for (const at of stamps) rect(g, at.x + at.r - dark, at.y + at.r - dark, dark, dark, shade);
  for (const at of stamps) rect(g, at.x - at.r + inset, at.y - at.r + inset, lit, lit, light);
};

const wheel = (g: G2, x: number, y: number, big: boolean, col: Hex, turned = false) => {
  const r = big ? 5 : 4;
  rect(g, x - r + 1, y - r + 1, r * 2 - 1, r * 2 - 1, Vb[0]);
  rect(g, x - r + 2, y - r, r * 2 - 3, 1, col);
  rect(g, x - r + 2, y + r, r * 2 - 3, 1, col);
  rect(g, x - r, y - r + 2, 1, r * 2 - 3, col);
  rect(g, x + r, y - r + 2, 1, r * 2 - 3, col);
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    rect(g, x + dx * (r - 1), y + dy * (r - 1), 1, 1, col);
    if (turned) for (let k = 1; k < r - 1; k++) rect(g, x + dx * k, y + dy * k, 1, 1, col);
  }
  if (!turned) {
    rect(g, x - r + 1, y, r * 2 - 1, 1, col);
    rect(g, x, y - r + 1, 1, r * 2 - 1, col);
  }
  if (big) rect(g, x - 1, y - 1, 3, 3, Vb[9]);
  else rect(g, x, y, 1, 1, Vb[9]);
};

const dial = (g: G2, x: number, y: number, r: number) => {
  rect(g, x - r + 3, y - r, r * 2 - 5, r * 2 + 1, Vb[0]);
  rect(g, x - r, y - r + 3, r * 2 + 1, r * 2 - 5, Vb[0]);
  rect(g, x - r + 1, y - r + 1, r * 2 - 1, r * 2 - 1, Vb[0]);
  rect(g, x - r + 3, y - r + 1, r * 2 - 5, r * 2 - 1, B.bone);
  rect(g, x - r + 1, y - r + 3, r * 2 - 1, r * 2 - 5, B.bone);
  rect(g, x - r + 2, y - r + 2, r * 2 - 3, r * 2 - 3, B.bone);
  for (let k = 0; k <= 6; k++) {
    const turn = lerp(-2.2, 2.2, k / 6);
    rect(g, Math.round(x + Math.sin(turn) * (r - 2)), Math.round(y - Math.cos(turn) * (r - 2)), 1, 1, Vb[3]);
  }
};

const needle = (g: G2, x: number, y: number, value: number) => {
  const turn = lerp(-2.2, 2.2, clamp(value));
  for (let k = 0; k <= 6; k++)
    rect(g, Math.round(x + Math.sin(turn) * k), Math.round(y - Math.cos(turn) * k), 1, 1, B.v500);
  rect(g, x - 1, y - 1, 3, 3, Vb[0]);
};

const fitting = (g: G2, at: Point, upright: boolean, r: number, { kind, side = 1 }: Fit, col: Hex) => {
  const { x, y } = at;
  const big = r > 4;
  const along = big ? 5 : 3;
  const across = r + 2;
  if (upright) {
    rect(g, x - across, y - along, across * 2, along * 2, Vb[5]);
    rect(g, x - across, y - along, across * 2, 1, Vb[8]);
    rect(g, x - across, y + along - 1, across * 2, 1, Vb[1]);
  } else {
    rect(g, x - along, y - across, along * 2, across * 2, Vb[5]);
    rect(g, x - along, y - across, along * 2, 1, Vb[8]);
    rect(g, x - along, y + across - 1, along * 2, 1, Vb[1]);
  }
  const reach = big ? 8 : 5;
  const out = upright ? { x: x + side * (across + reach), y } : { x, y: y - across - reach };
  const stem = () =>
    upright
      ? rect(g, Math.min(x + side * across, out.x), y - 1, reach, 2, Vb[7])
      : rect(g, x - 1, out.y, 2, reach, Vb[7]);
  if (kind === 'wheel') {
    wheel(g, x, y, big, col);
  } else if (kind === 'lever') {
    stem();
    for (let k = 0; k < (big ? 10 : 6); k++) rect(g, out.x + side * k, out.y - k, 2, 2, Vb[9]);
    rect(g, out.x + side * (big ? 10 : 6) - 1, out.y - (big ? 10 : 6) - 1, 4, 4, col);
  } else if (kind === 'tee') {
    stem();
    if (upright) rect(g, out.x - 1, y - (big ? 6 : 4), 3, big ? 12 : 8, col);
    else rect(g, x - (big ? 6 : 4), out.y - 1, big ? 12 : 8, 3, col);
  } else {
    stem();
    const d = big ? 4 : 3;
    rect(g, out.x - d + 1, out.y - d, d * 2 - 1, d * 2 + 1, Vb[0]);
    rect(g, out.x - d, out.y - d + 1, d * 2 + 1, d * 2 - 1, Vb[0]);
    rect(g, out.x - d + 1, out.y - d + 1, d * 2 - 1, d * 2 - 1, B.bone);
    rect(g, out.x, out.y - d + 2, 1, d - 1, col);
    rect(g, out.x, out.y, 1, 1, Vb[1]);
  }
};

const fitted = (g: G2, { points, fits }: Route, r: number, col: (k: number) => Hex) => {
  fits.forEach((fit, k) => {
    const from = points[fit.segment];
    const to = points[fit.segment + 1];
    if (!from || !to || (from.x !== to.x && from.y !== to.y)) return;
    const at = { x: Math.round(lerp(from.x, to.x, fit.share)), y: Math.round(lerp(from.y, to.y, fit.share)) };
    fitting(g, at, from.x === to.x, r, fit, col(k));
  });
};

const SERVICE_KINDS = ['wheel', 'lever', 'tee', 'gauge'] as const;

interface Service extends Route {
  r: number;
}

const serviceRoutes = (mains: readonly Route[], x0: number, x1: number, top: number, mouth: number, seed: number) => {
  const r = rng(seed);
  const kind = () => SERVICE_KINDS[Math.floor(r() * SERVICE_KINDS.length)] ?? 'wheel';
  const services: Service[] = [];
  const trunk: Point[] = [{ x: x0, y: top + 9 }];
  let low = false;
  for (let x = x0 + 90; x < x1 - 60; x += 120 + Math.floor(r() * 70)) {
    trunk.push({ x, y: top + (low ? 21 : 9) }, { x: x + 12, y: top + (low ? 9 : 21) });
    low = !low;
  }
  trunk.push({ x: x1, y: top + (low ? 21 : 9) });
  services.push({
    r: 3,
    points: trunk,
    fits: trunk.flatMap((_, k) =>
      k % 4 === 1 && k < trunk.length - 1 ? [{ segment: k, share: 0.5, kind: kind() } satisfies Fit] : [],
    ),
  });
  const low0 = mouth - 12;
  const ends = [x0, ...mains.map(({ points }) => (points.at(-1) as Point).x), x1];
  for (let k = 1; k < ends.length; k++) {
    const from = ends[k - 1] as number;
    const to = ends[k] as number;
    const step = Math.round(from + (to - from) * (0.3 + r() * 0.4));
    const rises = k % 2 === 1;
    const a = rises ? low0 : low0 - 10;
    const b = rises ? low0 - 10 : low0;
    services.push({
      r: 3,
      points: [
        { x: from, y: a },
        { x: step - 5, y: a },
        { x: step + 5, y: b },
        { x: to, y: b },
      ],
      fits: [{ segment: r() < 0.5 ? 0 : 2, share: 0.35 + r() * 0.3, kind: kind() }],
    });
    if (k % 2 === 0 && to - step > 50) {
      const x = step + 30;
      const jog = top + Math.round((b - top) * 0.45);
      services.push({
        r: 2,
        points: [
          { x, y: b },
          { x, y: jog + 10 },
          { x: x - 10, y: jog },
          { x: x - 10, y: top },
        ],
        fits: [{ segment: 0, share: 0.5, kind: kind(), side: 1 }],
      });
    }
  }
  mains.forEach(({ points }, i) => {
    const head = points[0] as Point;
    const drop = (points[1] as Point).y - head.y;
    if (drop < 30) return;
    const side = i % 2 ? 1 : -1;
    const x = head.x + side * 24;
    const y = head.y + Math.min(drop - 18, 16 + (i % 3) * 6);
    services.push({
      r: 2,
      points: [
        { x, y: head.y },
        { x, y },
        { x: x - side * 8, y: y + 8 },
        { x: head.x, y: y + 8 },
      ],
      fits: [],
    });
  });
  return services;
};

const wrapped = (value: number, by: number) => ((value % by) + by) % by;

export const canal = (story: Pick<StoryLevel, 'id' | 'name' | 'place'>): Declared<CanalLevel> => {
  const changes = story.place?.canal?.branches ?? [];
  const toasts = story.place?.canal?.toasts ?? {
    each: { one: 'change merged', many: 'changes merged' },
    done: 'Merged to main',
  };
  const total = changes.reduce((sum, count) => sum + count, 0);
  const level: CanalLevel = declared({
    id: story.id,
    kitId: 12,
    name: story.name,
    moteN: 0.8,
    ambient: CANAL_SOUNDS.ambient,
    layer: CANAL_SOUNDS.flow,
    layerShare: TRICKLE,
    c0: 0,
    c1: 0,
    ceil: 0,
    mouth: 0,
    bed: 0,
    ledge: { x: 0, w: 0, h: 0 },
    branches: [],
    relaid: false,
    rise: 0,
    flood: 0,
    open: 0,
    panel: 0,
    drift: 0,
    clock: 0,
    counted: 0,
    wcol: [],
    surface(x) {
      const { PY } = level.geometry;
      const surge = level.open * (2 + 2 * Math.sin((x - level.clock * 140) / 16));
      const still = lerp(level.bed, PY + 13, level.rise) - level.flood * 3 + surge;
      const under = level.branches.find((b) => b.pour >= 1 && Math.abs(x - b.x) < b.w / 2);
      return under ? still - 2 * (1 - Math.abs(x - under.x) / (under.w / 2)) : still;
    },
    layout(H) {
      const LW = Math.round(RW * LEVEL_WIDTH);
      const PY = Math.round(H * 0.66);
      level.ceil = Math.round(H * 0.1);
      level.mouth = Math.max(level.ceil + 12, PY - 64);
      level.bed = H - 12;
      const pad = { x: LW - 60 - 42, w: 30, y: PY };
      const x0 = 100;
      const x1 = LW - BANK;
      level.c0 = x0;
      level.c1 = x1;
      level.panel = x1 - 52;
      const plats = [{ x: 30, w: x0 - 30, y: PY, g: true }];
      let x = x0;
      for (let i = 0; i < SEGMENTS; i++) {
        const w = WALKS[i] ?? x1 - x;
        plats.push({ x, w, y: PY, g: true });
        x += w + (GAPS[i] ?? 0);
      }
      plats.push({ x: x1, w: LW - 60 - x1, y: PY, g: true });
      level.branches = plats
        .slice(1)
        .flatMap((b, i) => {
          const a = plats[i] as (typeof plats)[number];
          return b.x > a.x + a.w + 2 ? [{ x: a.x + a.w, w: b.x - (a.x + a.w) }] : [];
        })
        .map((gap, i) => ({
          x: gap.x + gap.w / 2,
          w: gap.w,
          changes: changes[i] ?? 0,
          open: false,
          at: 0,
          pour: 0,
        }));
      const walk = plats[3] as (typeof plats)[number];
      const ledge = { x: walk.x + 20, w: 28, h: 36 };
      level.ledge = ledge;
      level.relaid = true;
      level.rise = 0;
      level.flood = 0;
      level.open = 0;
      level.drift = 0;
      level.clock = 0;
      level.counted = 0;
      return {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: x1, x1: pad.x, y: PY },
        plats: [...plats, { x: ledge.x, w: ledge.w, y: PY - ledge.h, noRespawn: true }],
        collectible: {
          x: ledge.x + 14,
          y: PY - ledge.h - 13,
          ledgeY: PY - ledge.h,
          seed: 0,
          got: false,
          seen: 0,
          i: 0,
        },
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad, plats } = level.geometry;
      const { c0, c1, ledge: ld, mouth, bed } = level;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 141, NIGHT_V, level.ceil, true);
      rect(g, c0, PY - 1, c1 - c0, H - PY + 1, Vb[0]);
      for (const p of plats) {
        if (!p.g) continue;
        slab(g, p.x, PY, p.w, 8, 3, 0.05, COLD, STONE);
        hazard(g, p.x, PY + 8, p.w, 2, Vb[4], Vb[1]);
        if (p.x < c0 || p.x >= c1) continue;
        rect(g, p.x + 2, PY + 10, p.w - 4, H - PY - 10, Vb[2]);
        for (let y = PY + 22; y < H; y += 12) rect(g, p.x + 4, y, p.w - 8, 1, Vb[1]);
        rect(g, p.x + 2, PY + 10, p.w - 4, 3, Vb[1]);
        rect(g, p.x + 2, PY + 10, 2, H - PY - 10, Vb[4]);
        rect(g, p.x + p.w - 4, PY + 10, 2, H - PY - 10, Vb[4]);
        for (let k = 1; k <= CANAL_BRANCHES; k++)
          rect(g, p.x + 4, Math.round(lerp(bed, PY + 13, k / CANAL_BRANCHES)), k === CANAL_BRANCHES ? 8 : 4, 1, Vb[6]);
      }
      const accents = [B.v100, Vb[10], B.bone];
      const mains = level.branches.map((b, i) => routeOf(i, b.x, level.ceil, mouth - 6));
      for (const [n, service] of serviceRoutes(mains, c0 - 70, c1 + 70, level.ceil, mouth, 171).entries()) {
        tube(g, service.points, service.r, Vb[2], Vb[4], Vb[1]);
        fitted(g, service, service.r, (k) => accents[(n + k) % accents.length] as Hex);
      }
      level.branches.forEach((b, i) => {
        const route = mains[i] as Route;
        tube(g, route.points, MAIN, Vb[3], Vb[6], Vb[1]);
        for (let k = 1; k < route.points.length; k++) {
          const from = route.points[k - 1] as Point;
          const to = route.points[k] as Point;
          if (from.x === to.x && Math.abs(to.y - from.y) > 30) {
            const y = Math.round(lerp(from.y, to.y, 0.2));
            rect(g, from.x - 9, y, 18, 3, Vb[5]);
            rect(g, from.x - 9, y + 3, 18, 1, Vb[0]);
          }
        }
        fitted(g, route, MAIN, (k) => accents[(i + k) % accents.length] as Hex);
        rect(g, b.x - 10, mouth - 6, 20, 7, Vb[5]);
        rect(g, b.x - 10, mouth - 6, 20, 1, Vb[8]);
        rect(g, b.x - 6, mouth + 1, 12, 2, Vb[0]);
      });
      concrete(g, ld.x, PY - ld.h, ld.w, ld.h, 150);
      rect(g, ld.x, PY - ld.h, ld.w, 1, Vb[8]);
      hazard(g, ld.x, PY - ld.h + 2, ld.w, 2, Vb[4], Vb[1]);
      const pipeTop = PY + 14;
      const pipeH = H - pipeTop;
      rect(g, c1, pipeTop - 1, LW - c1, pipeH + 1, Vb[0]);
      rect(g, c1 + 6, pipeTop, LW - c1 - 6, pipeH, Vb[3]);
      rect(g, c1 + 6, pipeTop + 4, LW - c1 - 6, 3, Vb[6]);
      rect(g, c1 + 6, pipeTop + 11, LW - c1 - 6, 1, Vb[4]);
      rect(g, c1 + 6, pipeTop + Math.round(pipeH * 0.6), LW - c1 - 6, pipeH, Vb[2]);
      rect(g, c1 + 6, pipeTop + Math.round(pipeH * 0.85), LW - c1 - 6, pipeH, Vb[1]);
      for (let x = c1 + 4; x < LW; x += 144) {
        rect(g, x - 1, pipeTop - 4, 10, pipeH + 4, Vb[0]);
        rect(g, x, pipeTop - 4, 8, pipeH + 4, Vb[5]);
        rect(g, x, pipeTop - 4, 2, pipeH + 4, Vb[8]);
        rect(g, x + 6, pipeTop - 4, 2, pipeH + 4, Vb[2]);
        for (let y = pipeTop + 3; y < H; y += 11) rect(g, x + 3, y, 2, 2, Vb[1]);
      }
      const plaque = { x: c1 + 24, y: pipeTop + 14, w: digitsWidth('MAIN', 2) + 18, h: 24 };
      rect(g, plaque.x - 1, plaque.y - 1, plaque.w + 2, plaque.h + 2, Vb[0]);
      rect(g, plaque.x, plaque.y, plaque.w, plaque.h, Vb[6]);
      for (let y = plaque.y + 3; y < plaque.y + plaque.h - 2; y += 3) rect(g, plaque.x + 2, y, plaque.w - 4, 1, Vb[5]);
      rect(g, plaque.x, plaque.y, plaque.w, 1, Vb[9]);
      rect(g, plaque.x, plaque.y, 1, plaque.h, Vb[9]);
      rect(g, plaque.x, plaque.y + plaque.h - 2, plaque.w, 2, Vb[3]);
      rect(g, plaque.x + plaque.w - 1, plaque.y, 1, plaque.h, Vb[3]);
      for (const bx of [plaque.x + 3, plaque.x + plaque.w - 5])
        for (const by of [plaque.y + 3, plaque.y + plaque.h - 6]) {
          rect(g, bx, by, 2, 2, Vb[1]);
          rect(g, bx, by, 1, 1, Vb[9]);
        }
      digits(g, 'MAIN', plaque.x + 10, plaque.y + 8, 2, Vb[9]);
      digits(g, 'MAIN', plaque.x + 9, plaque.y + 7, 2, Vb[1]);
      const px = level.panel - PANEL.w / 2;
      const py = PY - PANEL.up;
      rect(g, level.panel - 3, level.ceil, 6, py - level.ceil, Vb[0]);
      rect(g, level.panel - 2, level.ceil, 4, py - level.ceil, Vb[2]);
      rect(g, level.panel - 2, level.ceil, 1, py - level.ceil, Vb[4]);
      rect(g, px - 1, py - 1, PANEL.w + 2, PANEL.h + 2, Vb[0]);
      rect(g, px, py, PANEL.w, PANEL.h, Vb[3]);
      rect(g, px, py, PANEL.w, 1, Vb[7]);
      rect(g, px, py + PANEL.h - 2, PANEL.w, 2, Vb[1]);
      rect(g, px + 3, py + 3, PANEL.w - 6, PANEL.h - 6, Vb[1]);
      for (const [bx, by] of [
        [1, 1],
        [PANEL.w - 3, 1],
        [1, PANEL.h - 3],
        [PANEL.w - 3, PANEL.h - 3],
      ] as const)
        rect(g, px + bx, py + by, 2, 2, Vb[6]);
      digits(g, 'MAIN', px + 6, py + 6, 1, Vb[8]);
      for (let k = 0; k < CANAL_BRANCHES; k++) rect(g, px + 35 + k * 8, py + 5, 6, 6, Vb[0]);
      for (const cx of [px + 17, px + 41]) dial(g, cx, py + 29, 9);
      rect(g, px + 55, py + 16, 10, 32, Vb[0]);
      rect(g, px + 68, py + 16, 7, 32, Vb[0]);
      rect(g, px + 71, py + 18, 1, 28, Vb[3]);
      rect(g, px + 5, py + 44, 46, 13, Vb[0]);
      padDraw(g, pad.x, PY, pad.w);
      level.wcol = [0, 1, 2].map((k) =>
        ditherV(
          canvasOf,
          2,
          H,
          [
            [B.v500, B.v300, B.v200][k] as string,
            mixc([B.v300, B.v200, B.v200][k] as string, Vb[2], 0.45),
            Vb[2],
            Vb[1],
          ],
          8,
          1,
        ),
      );
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      const reached = (b: Branch) => b.changes > 0 && ch.x > b.x - b.w / 2 - REACH;
      const poured = () => level.branches.reduce((sum, b) => sum + (b.pour >= 1 ? b.changes : 0), 0);
      const markOf = (b: Branch, i: number): Landmark => ({
        id: `branch-${i}`,
        text: `${formatFigure(b.changes)} ${nounOf(b.changes, toasts.each)}`,
        x: b.x,
        y: level.geometry.PY,
        top: level.mouth - MOUTH_CLEAR,
        reach: b.w / 2,
        unlisted: true,
      });
      if (level.relaid) {
        level.relaid = false;
        level.branches.forEach((b, i) => {
          if (!reached(b)) return;
          Object.assign(b, { open: true, at: level.drift - FLOATS * SPACING, pour: 1 });
          pin(play, markOf(b, i));
        });
        level.rise = poured() / Math.max(1, total);
        level.flood = level.done ? 1 : 0;
        level.open = level.done ? 1 : 0;
        if (level.done) level.counted = total;
      }
      level.branches.forEach((b, i) => {
        if (!b.open && reached(b)) {
          b.open = true;
          b.at = level.drift;
          glitch(play, 1);
          landmark(play, markOf(b, i));
          sound(play, CANAL_SOUNDS.pipe, pipePitch(i));
        }
        if (b.open) b.pour = Math.min(1, b.pour + dt * POUR);
      });
      level.rise = Math.min(poured() / Math.max(1, total), level.rise + dt * RISE);
      const opened = level.branches.filter((b) => b.open).length;
      level.layerShare = TRICKLE + (1 - TRICKLE) * (opened / Math.max(1, level.branches.length));
      if (!level.done) {
        level.counted = level.branches.reduce((sum, b) => sum + (b.open ? b.changes : 0), 0);
        if (ch.x >= level.panel - 6) {
          level.done = true;
          level.counted = total;
          glitch(play, 3);
          toast(play, toasts.done);
          sound(play, CANAL_SOUNDS.merged);
        }
      }
      level.flood = Math.min(1, level.flood + dt * (level.done ? 0.5 : 0));
      level.open = Math.min(1, level.open + dt * (level.done ? 1 / PUMPS_START : 0));
      level.clock = play.T;
      level.drift += dt * DRIFT * (1 + 2.5 * level.flood);
      waterFall(play, dt, Math.round(level.surface(ch.x)) + 4, { splash: CANAL_SOUNDS.splash });
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, frame: Frame<Play>) {
      const { T, H } = frame;
      const { c0, c1, mouth, rise } = level;
      const flow = Math.floor(T * (8 + 14 * rise + 30 * level.flood));
      const { PY } = level.geometry;
      const reach = c1 + 4;
      const column = level.wcol[rise > 0.66 ? 2 : rise > 0.33 ? 1 : 0];
      for (let x = c0; x < reach; x += 2) {
        const ys = Math.round(level.surface(x));
        if (column) {
          g.globalAlpha = 0.9;
          g.drawImage(column, 0, 0, 2, Math.min(H, Math.round((H - ys) * 2.4)), x, ys, 2, H - ys);
          g.globalAlpha = 1;
        }
        rect(g, x, ys, 2, 1, mixc(B.v300, B.v100, rise * 0.9));
        if (wrapped(x / 2 - flow, 7) === 0) rect(g, x, ys + 1, 2, 1, HC(x / 4, T * 0.4));
        if (rise > 0.5 && wrapped(x / 2 - flow, 5) === 0)
          rect(g, x, ys + 5 + Math.round(rise * 6), 2, 1, HC(x / 3 + 10, T * 0.4));
        if (wrapped(x / 2 - Math.floor(T * 6), 13) === 0)
          rect(g, x, ys + 8 + Math.floor((x * 7) % 40), 2, 1, rgba(B.bone, 0.3));
      }
      level.branches.forEach((b, i) => {
        const ys = Math.round(level.surface(b.x));
        rect(g, b.x - 2, mouth - 4, 4, 2, b.open ? B.v100 : Vb[2]);
        if (!b.open) {
          const drop = wrapped(T * 60 + i * 37, (ys - mouth) * 2.5);
          if (drop < ys - mouth) rect(g, b.x - 1, mouth + 2 + Math.floor(drop), 1, 2, rgba(B.v200, 0.7));
          return;
        }
        const head = Math.round(lerp(mouth + 2, ys, b.pour));
        for (let x = b.x - 4; x < b.x + 4; x += 2)
          for (let y = mouth + 2; y < head; y += 2)
            if (wrapped(y / 2 - flow * 2 + x, 4))
              rect(g, x, y, 2, 2, rgba(x === b.x - 4 || x === b.x + 2 ? B.v300 : B.v200, 0.75));
        if (b.pour < 1) return;
        const r = rng(Math.floor(T * 18) + i * 13);
        for (let k = 0; k < 9; k++)
          rect(g, b.x - 9 + Math.floor(r() * 18), ys - 1 - Math.floor(r() * 5), 1, 1, rgba(B.bone, 0.85));
        const span = c1 - b.x;
        for (let k = 0; k < Math.min(FLOATS, b.changes); k++) {
          const gone = level.drift - b.at - k * SPACING - 10;
          if (gone < 0) continue;
          const x = Math.round(b.x + (gone % span));
          const fy = Math.round(level.surface(x)) - 2 + (Math.floor(T * 3 + k + i) % 2);
          rect(g, x - 2, fy - 1, 5, 5, Vb[1]);
          rect(g, x - 1, fy, 3, 3, HC(i * 3 + k, T * 0.4));
          rect(g, x, fy + 1, 1, 1, B.bone);
        }
      });
      const px = level.panel - PANEL.w / 2;
      const py = PY - PANEL.up;
      for (const [k, b] of level.branches.entries()) {
        const lamp = level.done ? HC(k * 2, T * 0.4) : B.v100;
        rect(g, px + 36 + k * 8, py + 6, 4, 4, b.open ? lamp : Vb[3]);
      }
      needle(g, px + 17, py + 29, rise);
      const flowing = 0.5 * rise + 0.42 * level.flood;
      const flutter = Math.sin(T * 11) * 0.035 + Math.sin(T * 4.3 + 1) * 0.025;
      needle(g, px + 41, py + 29, flowing + (flowing > 0 ? flutter * (0.6 + level.flood) : 0));
      const bars = Math.round(rise * 10);
      for (let k = 0; k < bars; k++) rect(g, px + 57, py + 44 - k * 3, 6, 2, k > 7 ? B.v100 : B.v300);
      const knob = Math.round(lerp(py + 42, py + 20, level.open));
      rect(g, px + 66, knob - 3, 11, 7, Vb[0]);
      rect(g, px + 67, knob - 2, 9, 5, B.v200);
      rect(g, px + 67, knob - 2, 9, 1, B.bone);
      digits(g, String(level.counted).padStart(5, '0'), px + 9, py + 48, 1, level.done ? HC(0, T * 0.4) : B.v200);
      if (level.open > 0) {
        const ys = Math.round(level.surface(c1));
        const r = rng(Math.floor(T * 24));
        for (let k = 0; k < 26 * level.open; k++)
          rect(
            g,
            c1 - 24 + Math.floor(r() * 28),
            ys - 2 - Math.floor(r() * 9),
            1 + Math.floor(r() * 2),
            1,
            rgba(B.bone, 0.9),
          );
        for (let x = c0; x < reach; x += 2)
          if (wrapped(x / 2 - Math.floor(T * 60), 9) < 3)
            rect(g, x, Math.round(level.surface(x)) + 3 + ((x * 5) % 3) * 4, 2, 1, rgba(B.bone, 0.5 * level.flood));
      }
      drawSplash(g, frame, Math.round(level.surface(frame.play.level.splash?.x ?? c0)));
    },
    glow(frame) {
      const { cx, W } = frame;
      const { PY, pad } = level.geometry;
      const { c0, c1, mouth, rise } = level;
      for (let x = c0; x < c1; x += 36) {
        const sx = x - cx;
        if (sx < -40 || sx > W + 40) continue;
        const r = Math.round(W * 0.03) + Math.round(rise * 18);
        glowAt(frame, sx, level.surface(x) + 10, r, B.v300, 0.08 + 0.2 * rise + 0.1 * level.flood);
      }
      for (const b of level.branches) {
        if (!b.open) continue;
        glowAt(frame, b.x - cx, mouth, 10, B.v100, 0.5 * b.pour);
        glowAt(frame, b.x - cx, level.surface(b.x), Math.round(W * 0.03), B.v200, 0.22 * b.pour);
      }
      glowAt(frame, level.panel - cx, PY - PANEL.up + 30, Math.round(W * 0.08), B.v200, 0.12 + 0.4 * level.flood);
      glowAt(frame, c1 - cx, level.surface(c1), Math.round(W * 0.06), B.v100, 0.35 * level.open);
      glowAt(frame, pad.x + 15 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, H, cx }) {
      X.fillStyle = Vb[0];
      X.fillRect(0, 0, W, Math.round(H * 0.03));
      const px = Math.round(-cx * 1.3) - 20;
      X.fillRect(px, 0, 30, H);
      X.fillRect(px + Math.round(level.geometry.LW * 1.3) + 10, 0, 30, H);
    },
    atm(frame) {
      const { X, W, H, T, cx } = frame;
      const { PY, pad } = level.geometry;
      mist(frame, cx, PY + 20, 10, '#5b46b8', 0.14 + 0.1 * level.rise, 2, 161, 0.9);
      mist(frame, cx, PY - H * 0.25, H * 0.12, '#2a2448', 0.1, 1.5, 162, 0.3);
      X.globalCompositeOperation = 'lighter';
      soft(frame, W * 0.5, PY + 16, W * 0.5, '#7862c8', 0.05 + 0.1 * level.rise);
      if (level.done)
        rays(
          frame,
          level.c1 - cx,
          PY + 20,
          W * 0.7,
          B.v300,
          0.05 * level.flood,
          9,
          Math.PI * 1.5,
          -Math.PI / 2 + Math.sin(T * 0.08) * 0.08,
        );
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
