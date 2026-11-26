// Ported from kit 2026-11-08: level 4, Glow water (game.js 550-591).
import { rng } from '~/shared/seededRandom';
import type { GlowBud, StoryLevel } from '../../storyLevels';
import { glowAt, mist, type Star, shade, soft, stars } from '../atmosphere';
import { type Declared, declared, glitch, inCone, type Level, landmark, type Play, sound, toast } from '../engine';
import { bush, vineL } from '../foliage';
import { budPitch, GLOW_WATER_SOUNDS } from '../glowWaterSound';
import { bay, ditherV } from '../kitDither';
import { B, BR, eo, type Foliage, GRN, GROUND, type Hex, MOSS, mixc, rgba, TAU, type Trunk, Vb } from '../kitPalette';
import type { Built, Frame, LevelGeometry } from '../level';
import { SPLASH } from '../levelSound';
import { masonry, padDraw, rock, slab } from '../materials';
import { type G2, rect } from '../paint';
import {
  cliff,
  drawFar,
  drawShimmer,
  type Far,
  farPlanes,
  nearBank,
  overhang,
  skyBuild,
  washAll,
  wrapX,
} from '../scenery';
import { RW } from '../view';
import { drawSplash, mangrove, waterFall } from '../water';

export interface Lily {
  x: number;
  y: number;
  front: boolean;
  strk: boolean;
  on: boolean;
  lit: number;
  ph: number;
  s: number;
  units: number;
}

interface Span {
  x: number;
  w: number;
}

export interface GlowLevel extends Level {
  buds: Lily[];
  breaks: Span[];
  stones: (Span & { y: number })[];
  ledge: Span & { h: number };
  litN: number;
  WY: number;
}

interface Marsh {
  sky: HTMLCanvasElement;
  shm: HTMLCanvasElement;
  stars: Star[];
  horizon: Hex;
  far: Far;
  wat: HTMLCanvasElement;
  stacks: HTMLCanvasElement;
  bank: HTMLCanvasElement;
}

const YEAR_DAYS = 365;
const STREAK_CLEAR = 14;
const DRIFTS = 12;
const SKY = ['#121640', '#1d2153', '#1f3a86', '#27599f', '#2566b5', '#3f8edd'];
const V: Foliage = { o: '#07091c', d: '#0e1a34', m: '#152a48', l: '#224a5a', t: '#3f8a7c' };
const TK: Trunk = { o: '#05071a', d: '#0d1230', m: '#1a2448' };
const STACK_BUSH: Foliage = { o: '#06081a', d: '#0c1a2c', m: '#12283c', l: '#1a3a44', t: '#1a3a44' };
const CAUSEWAY = { t: Vb[5], f: Vb[3], s: Vb[2], edge: Vb[7], seam: Vb[4] };

const lilies = (buds: readonly GlowBud[], WY: number, LW: number): Lily[] => {
  const r = rng(44);
  const x0 = 70;
  const x1 = LW - 110;
  return buds.map(({ day, units, streak }) => {
    const u = (day + 0.5) / YEAR_DAYS;
    const m = Math.min(DRIFTS - 1, Math.floor(u * DRIFTS));
    const mx = x0 + ((x1 - x0) * (m + 0.5)) / DRIFTS;
    const x = mx + (((r() - 0.5) * (x1 - x0)) / DRIFTS) * 0.9;
    const lyr = r();
    const y = WY + (lyr < 0.5 ? 2 + r() * 5 : -2 - r() * 5);
    return { x, y, front: lyr < 0.5, strk: streak, on: false, lit: 0, ph: r() * TAU, s: r() < 0.3 ? 3 : 2, units };
  });
};

export const glowWater = (story: Pick<StoryLevel, 'id' | 'name' | 'place'>): Declared<GlowLevel> => {
  const buds = story.place?.glow?.buds ?? [];
  let marsh: Marsh | null = null;
  const level: GlowLevel = declared({
    id: story.id,
    kitId: 4,
    name: story.name,
    moteN: 0.9,
    ambient: GLOW_WATER_SOUNDS.ambient,
    buds: [],
    breaks: [],
    stones: [],
    ledge: { x: 0, w: 0, h: 0 },
    litN: 0,
    WY: 0,
    counted: 0,
    layout(H) {
      const LW = Math.round(RW * 2.5);
      const HOR = Math.round(H * 0.44);
      const PY = HOR + Math.round(H * 0.17);
      const WY = PY - 5;
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const breaks = [
        { x: Math.round(LW * 0.3), w: 42 },
        { x: Math.round(LW * 0.52), w: 46 },
        { x: Math.round(LW * 0.74), w: 40 },
      ];
      const plats: LevelGeometry['plats'] = [];
      let x = 36;
      for (const b of breaks) {
        plats.push({ x, w: b.x - x, y: PY, g: true });
        x = b.x + b.w;
      }
      plats.push({ x, w: LW - 60 - x, y: PY, g: true });
      const [first, , third] = breaks as [Span, Span, Span];
      const stones = [
        { x: first.x + 13, w: 16, y: PY - 6 },
        { x: third.x + 12, w: 16, y: PY - 7 },
      ];
      for (const s of stones) plats.push({ ...s, noRespawn: true });
      const ledge = { x: Math.round(LW * 0.62), w: 26, h: 34 };
      plats.push({ x: ledge.x, w: ledge.w, y: PY - ledge.h });
      level.WY = WY;
      level.breaks = breaks;
      level.stones = stones;
      level.ledge = ledge;
      level.buds = lilies(buds, WY, LW);
      level.litN = 0;
      level.counted = 0;
      return {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: pad.x - 140, x1: pad.x, y: PY },
        plats,
        collectible: {
          x: ledge.x + 13,
          y: PY - ledge.h - 13,
          ledgeY: PY - ledge.h,
          seed: 0,
          got: false,
          seen: 0,
          i: 0,
        },
        emit: [
          { x: LW * 0.5, y: WY - 14, r: LW * 0.5, rate: 1.6, c: GRN.a },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
        ],
      };
    },
    build(canvasOf, { W, H }) {
      const { LW, HOR, PY, pad, plats } = level.geometry;
      const { WY, ledge: ld, stones } = level;
      const sky = skyBuild(canvasOf, level.kitId, W, SKY, HOR + 1, null, null);
      const far = farPlanes(canvasOf, level.kitId, { W, H }, 884, '#2566b5', HOR, false);
      const mid = canvasOf(LW, H);
      const g = mid.getContext('2d') as G2;
      cliff(g, 0, 36, H, 41, false, V);
      cliff(g, LW - 60, 60, H, 42, false, V);
      overhang(g, 36, 36 + Math.round(LW * 0.34), Math.round(H * 0.17), 43, V, TK);
      overhang(g, Math.round(LW * 0.58), LW - 60, Math.round(H * 0.14), 47, V, TK);
      const rm = rng(45);
      for (let x = 90; x < LW - 120; x += 70 + Math.floor(rm() * 90)) {
        if (Math.abs(x - ld.x - 13) < 40) continue;
        mangrove(g, x, WY + 2, Math.round(H * (0.28 + rm() * 0.16)), 400 + x, V, TK);
        for (let k = 0; k < 3; k++)
          vineL(
            g,
            x - 12 + Math.floor(rm() * 24),
            WY - H * 0.2 + Math.floor(rm() * 20),
            10 + Math.floor(rm() * 22),
            420 + x + k,
            V,
          );
      }
      const stacks = canvasOf(LW, PY + 9);
      const sg = stacks.getContext('2d') as G2;
      for (let i = 0; i < 9; i++) {
        const x = Math.round(LW * (0.06 + i * 0.11) + rm() * 30);
        const w = 8 + Math.round(rm() * 14);
        const h = Math.round(H * (0.06 + rm() * 0.16));
        rock(sg, x, WY + 6 - h, w, h, 460 + i, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.2 });
        bush(sg, x - 5, WY + 6 - h - 2, w + 10, 6, 480 + i, STACK_BUSH, 0.6);
      }
      for (const p of plats) {
        if (!p.g) continue;
        slab(g, p.x, PY, p.w, 10, 3, 0, GRN, CAUSEWAY);
        masonry(g, p.x, PY + 3, p.w, 7, 490 + p.x, { base: Vb[3], dark: Vb[2], lite: Vb[4], moss: MOSS[1] });
      }
      for (const s of stones) {
        rock(g, s.x - 2, s.y, s.w + 4, PY - s.y + 10, 500 + s.x, { base: Vb[2], lite: Vb[4], dark: Vb[1], moss: 0.3 });
        rect(g, s.x, s.y, s.w, 1, Vb[8]);
      }
      rock(g, ld.x + 4, PY - ld.h + 6, ld.w - 8, ld.h + 4, 510, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.25 });
      slab(g, ld.x, PY - ld.h, ld.w, 6, 2, 0, GRN, GROUND);
      rect(g, ld.x, PY - ld.h, ld.w, 1, Vb[9]);
      for (let k = 0; k < ld.w; k += 4) if (rm() < 0.5) rect(g, ld.x + k, PY - ld.h - 1, 1, 1, MOSS[2]);
      for (const L of level.buds) {
        if (L.front) continue;
        rect(g, L.x - L.s, L.y, L.s * 2 + 1, 2, '#0a1a2a');
        rect(g, L.x - L.s + 1, L.y, L.s * 2 - 1, 1, '#12303c');
        rect(g, L.x, L.y - 1, 1, 1, GRN.d);
      }
      padDraw(g, pad.x, PY, pad.w);
      const built: Built = { mid, stacks, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      const water = [mixc(sky.horizon, B.b700, 0.4), B.b700, B.b900, B.ultra, '#121640'];
      const wat = ditherV(canvasOf, W, Math.max(1, H - WY), water, 8, 2);
      const bank = nearBank(canvasOf, W, H, 49);
      marsh = { sky: sky.sky, shm: sky.shm, stars: sky.stars, horizon: sky.horizon, far, wat, stacks, bank };
      return { ...built, wat };
    },
    step(dt, play) {
      const ch = play.runner;
      let sounded = false;
      for (const [i, L] of level.buds.entries()) {
        if (!L.on && (inCone(play, L.x, L.y) || Math.abs(ch.x - L.x) < 16)) {
          L.on = true;
          if (!sounded) sound(play, GLOW_WATER_SOUNDS.bud, budPitch(i));
          sounded = true;
          level.litN++;
          level.counted = (level.counted ?? 0) + L.units;
        }
        if (L.on) L.lit = Math.min(1, L.lit + dt * 1.8);
      }
      const streak = story.place?.glow?.streak;
      const coral = level.buds.filter((L) => L.strk);
      if (streak && coral.some((L) => L.on) && !play.labels.some(({ id }) => id === 'streak')) {
        const xs = coral.map((L) => L.x);
        const [left, right] = [Math.min(...xs), Math.max(...xs)];
        landmark(play, {
          id: 'streak',
          text: streak,
          x: (left + right) / 2,
          y: level.geometry.PY,
          top: Math.min(...coral.map((L) => L.y)) - STREAK_CLEAR,
          reach: Math.max(16, (right - left) / 2),
        });
      }
      if (!level.done && level.litN >= level.buds.length) {
        level.done = true;
        glitch(play, 2);
        toast(play, 'Glow water lit');
        sound(play, GLOW_WATER_SOUNDS.lit);
      }
      waterFall(play, dt, level.geometry.PY + 12, { splash: SPLASH });
    },
    back(frame) {
      if (!marsh) return;
      const { X, cx } = frame;
      const { HOR, PY } = level.geometry;
      X.drawImage(marsh.sky, 0, 0);
      drawShimmer(frame, marsh.shm, cx, 0);
      stars(frame, marsh.stars, 0);
      drawFar(frame, marsh.far, cx, HOR, PY, marsh.horizon);
      X.drawImage(marsh.wat, 0, level.WY);
      X.drawImage(marsh.stacks, Math.round(-cx * 0.6), 0);
    },
    live(g: G2, frame: Frame<Play>) {
      const { T, play } = frame;
      const { WY } = level;
      for (const L of level.buds) {
        const t = eo(L.lit);
        const col = L.strk ? BR.coral : GRN.a;
        const hi = L.strk ? '#ffd3d7' : GRN.b;
        if (L.front) {
          rect(g, L.x - L.s, L.y, L.s * 2 + 1, 2, '#0a1a2a');
          rect(g, L.x - L.s + 1, L.y, L.s * 2 - 1, 1, mixc('#12303c', GRN.c, t * 0.6));
        }
        if (t > 0) {
          const pl = 0.7 + 0.3 * Math.sin(T * 2 + L.ph);
          rect(g, L.x - 1, L.y - 2, 3, 2, mixc(GRN.d, col, t * pl));
          rect(g, L.x, L.y - 2, 1, 1, mixc(GRN.d, hi, t * pl));
          rect(g, L.x - 2, L.y, 5, 1, rgba(col, t * 0.45 * pl));
          rect(g, L.x, L.y - 3, 1, 1, rgba(hi, t * pl * 0.9));
          if (L.strk) rect(g, L.x - 1, L.y - 4, 3, 1, rgba(hi, t * pl * 0.5));
        }
      }
      const ch = play.runner;
      if (!ch.air && !ch.hidden && Math.abs(ch.vx) > 8) {
        const r = rng(Math.floor(T * 12));
        for (let k = 0; k < 4; k++)
          rect(
            g,
            ch.x - 10 + Math.floor(r() * 20),
            WY - 1 + Math.floor(r() * 2),
            2 + Math.floor(r() * 3),
            1,
            rgba(Vb[9], 0.5),
          );
      }
      drawSplash(g, frame, level.geometry.PY + 4);
    },
    glow(frame) {
      const { W, T, cx } = frame;
      const { PY, pad } = level.geometry;
      for (const L of level.buds) {
        const t = eo(L.lit);
        if (t <= 0) continue;
        const sx = L.x - cx;
        if (sx < -20 || sx > W + 20) continue;
        const col = L.strk ? B.r300 : B.mint;
        glowAt(frame, sx, L.y - 1, L.strk ? 14 : 10, col, 0.7 * t * (0.7 + 0.3 * Math.sin(T * 2 + L.ph)));
        glowAt(frame, sx, L.y + 6, L.strk ? 18 : 12, col, 0.22 * t);
      }
      glowAt(frame, pad.x + pad.w / 2 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg(frame) {
      const { X, W, T, cx } = frame;
      const { PY } = level.geometry;
      const { WY } = level;
      X.fillStyle = rgba('#27599f', 0.5);
      X.fillRect(0, WY, W, PY + 3 - WY);
      X.fillStyle = rgba(Vb[9], 0.25);
      for (let x = 0; x < W; x += 7)
        if (bay(x, Math.floor(T * 4)) < 0.5) X.fillRect(x + Math.floor(Math.sin(T * 2 + x * 0.1) * 2), WY, 3, 1);
      if (!marsh) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(marsh.bank, Math.round(o), 0);
      X.drawImage(marsh.bank, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, cx } = frame;
      const { HOR, PY, LW, pad } = level.geometry;
      const { WY } = level;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, '#3f8edd', 0.18, 'down');
      mist(frame, cx, WY - 4, 8, '#64a7e9', 0.14, 2, 81, 0.6);
      mist(frame, cx, WY + 10, 9, '#3f6ec0', 0.18, 4, 82, 0.9);
      mist(frame, cx, H * 0.84, 10, '#27387a', 0.22, 2, 83, 1.2);
      shade(frame, 36 - cx, H * 0.17, Math.round(LW * 0.34), H * 0.14, '#06071a', 0.5, 'down');
      X.globalCompositeOperation = 'lighter';
      const lit = level.buds.length ? level.litN / level.buds.length : 1;
      soft(frame, W * 0.5, WY + 10, W * 0.4, GRN.a, 0.05 + 0.08 * lit);
      soft(frame, pad.x + pad.w / 2 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
