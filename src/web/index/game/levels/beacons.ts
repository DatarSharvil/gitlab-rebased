// Ported from kit 2026-11-08: level 8, Beacons (game.js 787-811).
import { rng } from '~/shared/seededRandom';
import { CHANGES, type Noun, nounOf } from '../../levelCopy';
import type { Beacon } from '../../levelObjects';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, shade, soft, stars } from '../atmosphere';
import { BEACONS_SOUNDS, beaconPitch } from '../beaconsSound';
import { type Declared, declared, glitch, type Level, landmark, type Play, sound } from '../engine';
import { bush, canopy, grass } from '../foliage';
import { contextOf } from '../kitDither';
import {
  AMB,
  B,
  eo,
  type Foliage,
  GRN,
  MOSS,
  mixc,
  NIGHT_V,
  rgba,
  SKY_N2,
  TAU,
  TERR,
  TRK_N,
  type Trunk,
  Vb,
} from '../kitPalette';
import type { Frame } from '../level';
import { FIRE_G, flame, masonry, padDraw, rock, type Screen, slab, termFill, terminal, wrapVine } from '../materials';
import { type G2, rect } from '../paint';
import { digits } from '../pixelType';
import { cliff, drawFar, drawShimmer, type Far, farPlanes, type Sky, skyBuild, washAll, wrapX } from '../scenery';
import { RW } from '../view';

export interface Pillar {
  x: number;
  h: number;
  n: number;
  heat: number;
  i: number;
  label: string;
  on: boolean;
  lit: number;
}

interface Stone {
  x: number;
  w: number;
  h: number;
  /** Set once the runner lands on the stump; `lit` then climbs its vine from 0 at the roots to 1 at the top. */
  on: boolean;
  lit: number;
  seed: number;
}

type StumpShape = Pick<Stone, 'x' | 'w' | 'h'>;

export interface BeaconsLevel extends Level {
  beacons: Pillar[];
  /** Solid stumps in play order: past the spawn, a low and tall pair midway, past the last beacon. */
  stumps: Stone[];
  /** The tall stump midway along the row, holding the artifact. */
  perch: Stone;
  term: Screen;
  counted: number;
}

interface Backdrop {
  sky: Sky;
  far: Far;
  fgc: HTMLCanvasElement;
}

const HAZE = '#5a3a6e';
const FG_V: Foliage = { o: '#04040f', d: '#060612', m: '#080816', l: '#0a0a1c', t: '#0a0a1c' };
const FG_T: Trunk = { o: '#04040f', d: '#060612', m: '#080816' };
const BASE = 26;
const RISE = 9;
const NUMBER_DROP = 5;
const FLAME_TOP = 22;

export const beaconLabel = ({ name, merged, projects }: Beacon, i: number, noun: Noun) => {
  const named = name ?? `project ${i + 1}`;
  return `${projects > 1 ? `${named} and ${projects - 1} more` : named} · ${merged} ${nounOf(merged, noun)}`;
};

/** How much of the flames' sound burns before any beacon is lit: the deck's own torches. */
const EMBERS = 0.25;
/** A stump's vine lit in Glow water's mint once the runner lands on it, climbing in VINE_CLIMB seconds. */
const LIT_VINE: Foliage = { o: GRN.c, d: GRN.a, m: GRN.a, l: GRN.b, t: GRN.b };
const VINE_CLIMB = 0.8;
const VINE_PITCH = 22;
const VINE_LEAF = 6;
/** Two solid stumps midway along the row, a gap apart and climbed a jump at a time, the artifact on the taller. */
const STUMP = { w: 24, h: 40 } as const;
const PERCH = { w: 28, h: 80 } as const;
const STUMP_GAP = 26;
const CLEAR = 20;
const CLIMB = CLEAR + STUMP.w + STUMP_GAP + PERCH.w + CLEAR;
const SINGLE = CLEAR + STUMP.w + CLEAR;
/** A beacon's lamp head, the widest part of it, for spacing it among the stumps. */
const BEACON_W = 13;
const CENTRE = 0.47;

/** A cut stump: bark that flares to roots at the ground, a ringed top the runner stands on, splinters at the back. */
const stump = (g: G2, { x, w, h }: StumpShape, PY: number, seed: number) => {
  const r = rng(seed);
  const top = PY - h;
  const bark = mixc(TRK_N.m, Vb[2], 0.5);
  const lite = mixc(TRK_N.m, Vb[4], 0.6);
  for (let y = top + 3; y < PY; y++) {
    const flare = Math.round(Math.max(0, (y - (PY - 12)) / 12) ** 2 * 6);
    const lean = y > PY - 14 ? 0 : y % 9 < 4 ? 1 : 0;
    rect(g, x - flare - lean, y, w + flare * 2 + lean, 1, bark);
    rect(g, x - flare - lean, y, 2, 1, lite);
    rect(g, x + w + flare - 2, y, 2, 1, TRK_N.d);
  }
  for (let bx = x + 4; bx < x + w - 3; bx += 3 + Math.floor(r() * 4)) {
    const y0 = top + 5 + Math.floor(r() * 10);
    const y1 = PY - 2 - Math.floor(r() * 10);
    rect(g, bx, y0, 1, y1 - y0, TRK_N.d);
    if (r() < 0.5) rect(g, bx + 1, y0 + Math.floor(r() * (y1 - y0)), 1, 3, lite);
  }
  for (const side of [-1, 1]) {
    const reach = 6 + Math.floor(r() * 6);
    const x0 = side < 0 ? x - 6 : x + w + 6;
    for (let k = 0; k < reach; k++) rect(g, x0 + side * k, PY - 2 + Math.floor(k / 4), 2, 2 - Math.floor(k / 6), bark);
  }
  rect(g, x - 1, top, w + 2, 4, mixc(B.sand, Vb[4], 0.7));
  rect(g, x + 1, top + 1, w - 2, 2, mixc(B.sand, Vb[3], 0.75));
  rect(g, x + 4, top + 1, w - 8, 1, mixc(B.sand, Vb[4], 0.6));
  rect(g, x + w / 2 - 2, top + 2, 4, 1, mixc(B.sand, Vb[5], 0.5));
  rect(g, x - 1, top + 3, w + 2, 1, TRK_N.d);
  for (let k = 0; k < 4; k++) {
    const sx = x + 1 + Math.floor(r() * (w - 4));
    const sh = 2 + Math.floor(r() * 4);
    rect(g, sx, top - sh, 2, sh, bark);
    rect(g, sx, top - sh, 1, sh, lite);
  }
  for (let k = 0; k < w; k += 2) if (r() < 0.4) rect(g, x + k, top - 1, 2, 1, MOSS[1]);
  stumpVine(g, { x, w, h }, PY, seed, NIGHT_V);
};

interface VineDot {
  x: number;
  y: number;
  front: boolean;
  leaf: boolean;
}

/** A vine spiralling up a stump, seen on the trunk's front and glimpsed at its edges, up to `reach` of the way. */
const vinePath = ({ x, w, h }: StumpShape, PY: number, seed: number, reach = 1): VineDot[] => {
  const bottom = PY - 4;
  const end = bottom - (h - 10) * reach;
  const turn = rng(seed)() * TAU;
  const half = w / 2;
  const dots: VineDot[] = [];
  for (let y = bottom; y > end; y--) {
    const up = bottom - y;
    const a = turn + (up / VINE_PITCH) * TAU;
    const vx = Math.round(x + half + Math.sin(a) * half);
    const front = Math.cos(a) > 0;
    if (front || Math.abs(Math.sin(a)) > 0.8) dots.push({ x: vx, y, front, leaf: front && up % VINE_LEAF === 0 });
  }
  return dots;
};

const litStumps = ({ stumps }: Pick<BeaconsLevel, 'stumps'>) => stumps.filter(({ lit }) => lit > 0);

const stumpAt = (x: number, size: { w: number; h: number }, seed: number): Stone => ({
  x,
  ...size,
  on: false,
  lit: 0,
  seed,
});

const stumpVine = (g: G2, stone: StumpShape, PY: number, seed: number, p: Foliage, reach = 1) => {
  for (const { x, y, front, leaf } of vinePath(stone, PY, seed, reach)) {
    if (!front) {
      rect(g, x - (x > stone.x + stone.w / 2 ? 1 : 0), y, 1, 1, p.o);
      continue;
    }
    rect(g, x - 1, y, 2, 1, p.d);
    if (leaf) {
      rect(g, x, y - 1, 2, 1, p.m);
      rect(g, x + 1, y - 2, 1, 1, p.l);
    }
  }
};

export const beacons = (
  story: Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy' | 'noun'>,
): Declared<BeaconsLevel> => {
  const rows = story.objects?.beacons ?? [];
  const projects = story.copy.counter?.total ?? rows.reduce((sum, row) => sum + row.projects, 0);
  let backdrop: Backdrop | null = null;
  const level: BeaconsLevel = declared({
    id: story.id,
    kitId: 8,
    name: story.name,
    moteN: 0.6,
    ambient: BEACONS_SOUNDS.ambient,
    layer: BEACONS_SOUNDS.flames,
    layerShare: EMBERS,
    beacons: [],
    stumps: [],
    perch: stumpAt(0, PERCH, 0),
    term: { x: 0, y: 0, w: 0, h: 0 },
    counted: 0,
    layout(H) {
      const ROW = Math.round(RW * 1.9);
      const LW = ROW + CLIMB + SINGLE * 2;
      const HOR = Math.round(H * 0.46);
      const PY = HOR + Math.round(H * 0.14);
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const nb = rows.length;
      const span = Math.min(0.66, 0.08 * nb + 0.1);
      const most = Math.max(1, ...rows.map(({ merged }) => merged));
      const rise = Math.min(RISE, (PY - Math.round(H * 0.3) - BASE) / most);
      const pairAfter = Math.ceil(nb / 2) - 1;
      const gaps = [
        { after: Math.min(0, nb - 1), pair: false },
        { after: pairAfter, pair: true },
        { after: Math.max(nb - 3, pairAfter), pair: false },
      ];
      const order: ({ beacon: number } | { pair: boolean })[] = [];
      for (const gap of gaps) if (gap.after < 0) order.push(gap);
      rows.forEach((_, i) => {
        order.push({ beacon: i });
        for (const gap of gaps) if (gap.after === i) order.push(gap);
      });
      const widthOf = (item: (typeof order)[number]) =>
        'beacon' in item ? BEACON_W : item.pair ? STUMP.w + STUMP_GAP + PERCH.w : STUMP.w;
      const run = Math.round(ROW * span) + CLIMB + SINGLE * 2;
      const used = order.reduce((sum, item) => sum + widthOf(item), 0);
      const beat = (run - used) / Math.max(1, order.length - 1);
      const lefts: number[] = [];
      order.reduce(
        (left, item) => {
          lefts.push(Math.round(left));
          return left + widthOf(item) + beat;
        },
        Math.round(ROW * (CENTRE - span / 2)),
      );
      level.beacons = [];
      level.stumps = [];
      let laid = 0;
      order.forEach((item, k) => {
        const left = lefts[k] ?? 0;
        if ('beacon' in item) {
          const row = rows[item.beacon];
          if (!row) return;
          const h = BASE + Math.round(row.merged * rise);
          level.beacons.push({
            x: left + Math.floor(BEACON_W / 2),
            h,
            n: row.merged,
            heat: (h - BASE) / RISE,
            i: item.beacon,
            label: beaconLabel(row, item.beacon, story.noun ?? CHANGES),
            on: false,
            lit: 0,
          });
          return;
        }
        const low = stumpAt(left, STUMP, 890 + laid++);
        level.stumps.push(low);
        if (item.pair) {
          level.perch = stumpAt(low.x + STUMP.w + STUMP_GAP, PERCH, 890 + laid++);
          level.stumps.push(level.perch);
        }
      });
      level.term = { x: Math.round(LW * 0.9) - 26, y: PY - 96, w: 52, h: 40 };
      level.counted = 0;
      const pr = level.perch;
      return {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: level.term.x, x1: pad.x, y: PY },
        plats: [
          { x: 36, w: LW - 96, y: PY, g: true },
          ...level.stumps.map((s) => ({ x: s.x, w: s.w, y: PY - s.h, solid: true })),
        ],
        collectible: { x: pr.x + pr.w / 2, y: PY - pr.h - 13, ledgeY: PY - pr.h, seed: 0, got: false, seen: 0, i: 0 },
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, view) {
      const { W, H } = view;
      const { LW, LH, HOR, PY, pad } = level.geometry;
      const V = NIGHT_V;
      const sky = skyBuild(canvasOf, level.kitId, W, SKY_N2, HOR + 1, null, null);
      const far = farPlanes(canvasOf, level.kitId, view, 888, HAZE, HOR, true);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      cliff(g, 0, 36, LH, 81, false, V);
      cliff(g, LW - 60, 60, LH, 82, false, V);
      const deck = Math.round(H * 0.1);
      slab(g, 36, PY, LW - 96, deck, 4, 0.08, AMB, TERR);
      masonry(g, 36, PY + 4, LW - 96, deck - 4, 83, { base: Vb[3], dark: Vb[2], lite: Vb[4], moss: MOSS[0] });
      rect(g, 36, PY, LW - 96, 1, Vb[7]);
      grass(g, 40, LW - 64, PY, 84, V, 0.5, '#b3ade2');
      rock(g, 36, PY + deck, LW - 96, H, 85, { base: Vb[0], lite: Vb[1], dark: '#050518', moss: 0.04 });
      const rg = rng(86);
      for (let x = 44; x < LW - 80; x += 26 + Math.floor(rg() * 40))
        if (
          !level.beacons.some((b) => Math.abs(x - b.x) < 16) &&
          !level.stumps.some((s) => x > s.x - 20 && x < s.x + s.w + 4)
        )
          bush(g, x, PY, 12 + Math.floor(rg() * 18), 6 + Math.floor(rg() * 10), 860 + x, V, 0.6);
      for (const b of level.beacons) {
        const top = PY - b.h;
        rect(g, b.x - 2, top, 5, b.h, Vb[3]);
        rect(g, b.x - 2, top, 1, b.h, Vb[5]);
        rect(g, b.x + 2, top, 1, b.h, Vb[2]);
        rect(g, b.x - 6, top - 7, 13, 7, Vb[2]);
        rect(g, b.x - 5, top - 6, 11, 5, Vb[0]);
        rect(g, b.x - 6, top - 8, 13, 1, Vb[5]);
        for (let y = top + 8; y < PY - 4; y += 10) rect(g, b.x - 3, y, 7, 1, Vb[2]);
        wrapVine(g, b.x - 3, top + 6, 7, b.h - 8, 870 + b.i, V);
        digits(g, String(b.n), b.x - 1, PY + NUMBER_DROP, 1, Vb[7]);
      }
      for (const s of level.stumps) stump(g, s, PY, s.seed);
      const t = level.term;
      terminal(g, t.x, t.y, t.w, t.h, 87);
      padDraw(g, pad.x, PY, pad.w);
      const fgc = canvasOf(W * 2, H);
      canopy(contextOf(fgc), 0, W * 2, H * 0.1, 880, FG_V, FG_T);
      const built = { mid, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      backdrop = { sky, far, fgc };
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      for (const stone of level.stumps) {
        const standing = !ch.air && Math.abs(ch.y - (level.geometry.PY - stone.h)) < 1;
        if (standing && ch.x >= stone.x - 6 && ch.x <= stone.x + stone.w + 6) stone.on = true;
        if (stone.on) stone.lit = Math.min(1, stone.lit + dt / VINE_CLIMB);
      }
      let n = 0;
      let counted = 0;
      const { PY } = level.geometry;
      for (const b of level.beacons) {
        if (!b.on && ch.x > b.x - 14) {
          b.on = true;
          glitch(play, 1);
          const href = rows[b.i]?.href;
          landmark(play, {
            id: `beacon-${b.i}`,
            text: b.label,
            x: b.x,
            y: PY,
            top: PY - b.h - FLAME_TOP,
            ...(href && { href }),
          });
          const greatest = b.n >= Math.max(...level.beacons.map((other) => other.n));
          sound(play, greatest ? BEACONS_SOUNDS.greatBeacon : BEACONS_SOUNDS.beacon, beaconPitch(b.i));
        }
        if (b.on) {
          b.lit = Math.min(1, b.lit + dt * 1.6);
          n++;
          counted += rows[b.i]?.projects ?? 1;
        }
      }
      level.layerShare = EMBERS + (1 - EMBERS) * (n / Math.max(1, level.beacons.length));
      if (!level.done) {
        level.counted = Math.min(projects, counted);
        if (n >= level.beacons.length) {
          level.done = true;
          sound(play, BEACONS_SOUNDS.lit);
        }
      }
    },
    back(frame) {
      if (!backdrop) return;
      const { X, W, H, cx } = frame;
      const { HOR, PY } = level.geometry;
      X.drawImage(backdrop.sky.sky, 0, 0);
      drawShimmer(frame, backdrop.sky.shm, cx, 0);
      stars(frame, backdrop.sky.stars, 0);
      drawFar(frame, backdrop.far, cx, HOR, PY, backdrop.sky.horizon);
      X.fillStyle = Vb[0];
      X.fillRect(0, PY + 8, W, H);
    },
    live(g: G2, { T }: Frame<Play>) {
      const { PY } = level.geometry;
      for (const stone of litStumps(level)) {
        const pulse = 0.75 + 0.25 * Math.sin(T * 2 + stone.seed);
        stumpVine(g, stone, PY, stone.seed, { ...LIT_VINE, d: mixc(GRN.d, GRN.a, pulse) }, eo(stone.lit));
      }
      for (const b of level.beacons) {
        const t = eo(b.lit);
        if (t <= 0) continue;
        flame(g, b.x, PY - b.h - 7, T, b.i * 3, 0.7 + b.heat * 0.1, FIRE_G);
        digits(g, String(b.n), b.x - 1, PY + NUMBER_DROP, 1, mixc(Vb[7], B.sand, t));
        if (t < 1)
          for (let a = 0; a < 10; a++) {
            const an = (a / 10) * TAU;
            const rr = t * 22;
            rect(g, b.x + Math.cos(an) * rr, PY - b.h - 6 + Math.sin(an) * rr * 0.5, 1, 1, rgba(AMB.b, 1 - t));
          }
      }
      const n = level.beacons.filter((b) => b.on).length;
      termFill(g, level.term, n, level.beacons.length, AMB.a, T);
    },
    glow(frame) {
      const { W, cx } = frame;
      const { PY, pad } = level.geometry;
      for (const b of level.beacons) {
        const t = eo(b.lit);
        if (t > 0) glowAt(frame, b.x - cx, PY - b.h - 8, Math.round(W * (0.045 + b.heat * 0.007)), B.gold, 0.5 * t);
      }
      for (const stone of litStumps(level)) {
        const t = eo(stone.lit);
        const pulse = 0.7 + 0.3 * Math.sin(frame.T * 2 + stone.seed);
        for (const dot of vinePath(stone, PY, stone.seed, t))
          if (dot.leaf) glowAt(frame, dot.x - cx, dot.y - 1, 8, B.mint, 0.55 * t * pulse);
        glowAt(frame, stone.x + stone.w / 2 - cx, PY - stone.h / 2, Math.round(W * 0.05), B.mint, 0.18 * t);
      }
      glowAt(frame, level.term.x + 26 - cx, level.term.y + 20, Math.round(W * 0.05), AMB.a, 0.18);
      glowAt(frame, pad.x + 15 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, cx }) {
      if (!backdrop) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(backdrop.fgc, Math.round(o), 0);
      X.drawImage(backdrop.fgc, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, cx } = frame;
      const { HOR, PY, pad } = level.geometry;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, HAZE, 0.22, 'down');
      mist(frame, cx, PY - 4, 10, '#6a5f9a', 0.16, 2, 131, 0.6);
      mist(frame, cx, H * 0.86, 10, '#2a2448', 0.2, 2, 132, 1.2);
      X.globalCompositeOperation = 'lighter';
      for (const b of level.beacons) {
        const t = eo(b.lit);
        if (t > 0) soft(frame, b.x - cx, PY - b.h - 8, W * 0.12, B.gold, 0.12 * t);
      }
      for (const stone of litStumps(level))
        soft(frame, stone.x + stone.w / 2 - cx, PY - stone.h / 2, W * 0.1, GRN.a, 0.09 * eo(stone.lit));
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
