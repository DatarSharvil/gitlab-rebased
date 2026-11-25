// Ported from kit 2026-11-08: level 3, Boardwalk (game.js 411-454).
import { rng } from '~/shared/seededRandom';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, shade, soft, stars } from '../atmosphere';
import { BOARDWALK_SOUNDS, plankPitch } from '../boardwalkSound';
import { glitch, type Level, type Play, sound, toast } from '../engine';
import { bush } from '../foliage';
import { contextOf } from '../kitDither';
import { AMB, B, eback, eo, GROUND, lerp, mixc, NIGHT_V, rgba, SKY_N2, TRK_N, Vb, WOOD } from '../kitPalette';
import type { Frame, LevelGeometry, Plat } from '../level';
import { SPLASH } from '../levelSound';
import { flame, hazard, lantern, PLATE, padDraw, plating, rock, slab } from '../materials';
import { type G2, rect } from '../paint';
import {
  cliff,
  drawFar,
  drawShimmer,
  type Far,
  farPlanes,
  nearBank,
  overhang,
  type Sky,
  shore,
  skyBuild,
  undergrowth,
  washAll,
  waterC,
  wrapX,
} from '../scenery';
import { RW } from '../view';
import { drawSplash } from '../water';

export type BoardwalkStory = Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy'>;

export interface Plank {
  x: number;
  w: number;
  t: number;
  on: boolean;
  baked: boolean;
  i: number;
}

interface PlankPlat extends Plat {
  plank?: Plank;
}

export interface BoardwalkLevel extends Level {
  planks: Plank[];
  lamps: Plank[];
  ledge: { x: number; w: number; h: number };
  laid: number;
}

const X0 = 96;
const GAP = 34;
const LEDGE_AT = 18;
const LEDGE_WIDEST = 22;
const RISE_AHEAD = 46;
const RESPAWN_AFTER = 0.55;

const empty: LevelGeometry = {
  LW: 0,
  LH: 0,
  HOR: 0,
  PY: 0,
  plats: [],
  spawn: { x: 0, y: 0 },
  pad: { x: 0, y: 0, w: 0 },
  collectible: null,
  emit: [],
};

const UNDER = { o: '#090a20', d: '#111538', m: '#1a2350', l: '#263466', t: '#324478' };
const STACK_LEAVES = { o: '#07081c', d: '#10142e', m: '#1a2242', l: '#273456', t: '#273456' };

const bake = (g: G2, p: Plank, PY: number) => {
  slab(g, p.x, PY, p.w, 9, 3, 0, AMB, WOOD);
  rect(g, p.x, PY, p.w, 1, mixc(WOOD.edge, B.gold, 0.75));
  for (let k = 3; k < p.w - 2; k += 6) rect(g, p.x + k, PY + 1, 1, 2, WOOD.s);
  rect(g, p.x + 2, PY + 9, 2, 10, Vb[0]);
  rect(g, p.x + p.w - 4, PY + 9, 2, 10, Vb[0]);
  rect(g, p.x + 2, PY + 9, 1, 10, Vb[2]);
  rect(g, p.x + p.w - 4, PY + 9, 1, 10, Vb[2]);
  p.baked = true;
};

export const boardwalk = (story: BoardwalkStory): BoardwalkLevel => {
  const count = story.objects?.planks?.count ?? 0;
  const per = story.objects?.planks?.per ?? 1;
  const lines = story.objects?.planks?.monthLines ?? [];
  const total = story.copy.counter?.total ?? count;
  let backdrop: { sky: Sky; far: Far; bank: HTMLCanvasElement } | null = null;
  const level: BoardwalkLevel = {
    id: story.id,
    kitId: 3,
    name: story.name,
    moteN: 0.5,
    ambient: BOARDWALK_SOUNDS.ambient,
    captionBand: true,
    geometry: empty,
    planks: [],
    lamps: [],
    ledge: { x: 0, w: 0, h: 0 },
    laid: 0,
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    layout(H) {
      const LW = Math.round(RW * 2.3);
      const HOR = Math.round(H * 0.46);
      const PY = HOR + Math.round(H * 0.14);
      const xEnd = LW - 60 - 70;
      const pitch = Math.floor((xEnd - X0 - lines.length * GAP) / count);
      const pw = pitch - 5;
      const planks: Plank[] = [];
      let x = X0;
      for (let i = 0; i < count; i++) {
        planks.push({ x, w: pw, t: 0, on: false, baked: false, i });
        x += pitch;
        if (lines.includes(i + 1)) x += GAP;
      }
      level.planks = planks;
      level.lamps = lines.flatMap((line) => planks[line - 1] ?? []);
      level.laid = 0;
      level.counted = undefined;
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const plats: PlankPlat[] = [
        { x: 36, w: X0 - 36 - 4, y: PY, g: true },
        { x: xEnd - 4, w: LW - 60 - (xEnd - 4), y: PY, g: true },
        ...planks.map((plank) => ({ x: plank.x, w: plank.w, y: PY, plank })),
      ];
      const lp = planks[count > LEDGE_AT ? LEDGE_AT : Math.floor(count / 2)] ?? { x: X0, w: pw };
      const lw = Math.min(lp.w, LEDGE_WIDEST);
      level.ledge = { x: lp.x + (lp.w - lw) / 2 - 4, w: lw + 8, h: 36 };
      const ld = level.ledge;
      plats.push({ x: ld.x, w: ld.w, y: PY - ld.h });
      level.geometry = {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: (plats[1]?.x ?? 0) + 6, x1: pad.x, y: PY },
        plats,
        collectible: { x: ld.x + ld.w / 2, y: PY - ld.h - 13, ledgeY: PY - ld.h, seed: 0, got: false, seen: 0, i: 0 },
        emit: [
          ...level.lamps.map((p) => ({ x: p.x + p.w - 4, y: PY - 22, r: 8, rate: 0.5, c: AMB.b })),
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
        ],
      };
    },
    build(canvasOf, { W, H }) {
      const { LW, HOR, PY, pad, plats } = level.geometry;
      const sky = skyBuild(
        canvasOf,
        level.kitId,
        W,
        SKY_N2,
        HOR + 1,
        [Math.round(W * 0.6), Math.round(HOR * 0.36), Math.round(Math.min(W, H) * 0.06)],
        null,
      );
      const far = farPlanes(canvasOf, level.kitId, { W, H }, 883, '#3a2e7a', HOR, true);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      cliff(g, 0, 36, H, 21, false, NIGHT_V);
      cliff(g, LW - 60, 60, H, 22, false, NIGHT_V);
      overhang(g, 36, 36 + Math.round(LW * 0.2), Math.round(H * 0.16), 23, NIGHT_V, TRK_N);
      overhang(g, Math.round(LW * 0.78), LW - 60, Math.round(H * 0.12), 27, NIGHT_V, TRK_N);
      const xEnd = plats[1]?.x ?? LW - 60;
      shore(g, PY, 33, NIGHT_V, 36, X0 - 4);
      shore(g, PY, 34, NIGHT_V, xEnd, LW - 60);
      const stacks = canvasOf(LW, PY + 9);
      const sg = contextOf(stacks);
      const rk = rng(79);
      for (let i = 0; i < 9; i++) {
        const x = Math.round(LW * (0.1 + i * 0.1) + rk() * 30);
        const w = 8 + Math.round(rk() * 12);
        const h = Math.round(H * (0.08 + rk() * 0.2));
        rock(sg, x, PY + 8 - h, w, h, 520 + i, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.1 });
        bush(sg, x - 4, PY + 8 - h - 2, w + 8, 6, 560 + i, STACK_LEAVES, 0.6);
      }
      for (let i = 0; i < 14; i++) {
        const x = Math.round(X0 + rk() * (xEnd - X0));
        const h = 6 + Math.round(rk() * 22);
        rect(sg, x, PY + 8 - h, 2, h, Vb[1]);
        rect(sg, x, PY + 8 - h, 1, h, Vb[2]);
        if (rk() < 0.5) rect(sg, x - 1, PY + 8 - h, 4, 1, Vb[3]);
      }
      const under = undergrowth(canvasOf, LW, PY, 199, UNDER);
      const cy = Math.round(H * 0.24);
      rect(g, 36, cy, LW - 96, 2, Vb[2]);
      rect(g, 36, cy, LW - 96, 1, Vb[3]);
      for (let x = 120; x < LW - 100; x += 170) {
        rect(g, x, cy - 6, 4, 8, Vb[3]);
        rect(g, x + 1, cy - 6, 1, 8, Vb[5]);
        rect(g, x + 1, cy + 3, 2, 1, x % 340 ? Vb[8] : AMB.a);
      }
      for (const p of level.lamps) lantern(g, p.x + p.w - 4, PY, false);
      const ld = level.ledge;
      plating(g, ld.x + ld.w / 2 - 5, PY - ld.h + 6, 10, ld.h - 6, 88, PLATE);
      slab(g, ld.x, PY - ld.h, ld.w, 6, 2, 0, AMB, GROUND);
      rect(g, ld.x, PY - ld.h, ld.w, 1, Vb[9]);
      hazard(g, ld.x + ld.w / 2 - 5, PY - ld.h + 7, 10, 2, Vb[4], Vb[1]);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, stacks, under, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      for (const p of level.planks) if (p.t >= 1) bake(g, p, PY);
      backdrop = { sky, far, bank: nearBank(canvasOf, W, H, 39) };
      return { ...built, wat: waterC(canvasOf, { W, H }, PY, '#3a2f6e') };
    },
    step(dt, play) {
      const { PY, plats } = level.geometry;
      const ch = play.runner;
      for (const p of level.planks) {
        if (!p.on && ch.x > p.x - RISE_AHEAD) {
          p.on = true;
          level.laid++;
          sound(play, BOARDWALK_SOUNDS.plank, plankPitch(p.i));
          level.counted = Math.min(total, level.laid * per);
        }
        if (p.on && p.t < 1) {
          p.t = Math.min(1, p.t + dt * 2.6);
          const mid = level.built?.mid;
          if (p.t >= 1 && !p.baked && mid) bake(contextOf(mid), p, PY);
        }
      }
      if (level.laid === count && !level.done) {
        level.done = true;
        glitch(play, 2);
        toast(play, 'Boardwalk laid');
        sound(play, BOARDWALK_SOUNDS.laid);
      }
      if (ch.y > PY + 12 && !level.fall && !play.tp) {
        level.fall = 1;
        level.fT = 0;
        glitch(play, 2);
        toast(play, 'Into the water');
        sound(play, SPLASH);
        level.splash = { x: ch.x, t: 0 };
      }
      if (level.fall) {
        level.fT += dt;
        if (level.fT > RESPAWN_AFTER) {
          const back = (plats as PlankPlat[])
            .filter((p) => p.y === PY && p.x + p.w < ch.x - 10 && (!p.plank || p.plank.t >= 1))
            .sort((a, b) => b.x - a.x)[0];
          ch.x = back ? back.x + back.w - 10 : 60;
          ch.y = PY;
          ch.vy = 0;
          ch.vx = 0;
          ch.air = 0;
          level.fall = 0;
        }
      }
      if (level.splash) {
        level.splash.t += dt;
        if (level.splash.t > 1) level.splash = null;
      }
    },
    back(frame) {
      const { X, cx } = frame;
      const built = level.built;
      if (!backdrop || !built) return;
      const { sky, far } = backdrop;
      const { HOR, PY } = level.geometry;
      X.drawImage(sky.sky, 0, 0);
      drawShimmer(frame, sky.shm, cx, 0);
      stars(frame, sky.stars, 0);
      drawFar(frame, far, cx, HOR, PY, sky.horizon);
      if (built.wat) X.drawImage(built.wat, 0, PY + 8);
      if (built.stacks) X.drawImage(built.stacks, Math.round(-cx * 0.6), 0);
      if (built.under) X.drawImage(built.under, Math.round(-cx * 0.8), 0);
    },
    live(g: G2, frame: Frame<Play>) {
      const { T } = frame;
      const { PY } = level.geometry;
      for (const p of level.planks) {
        if (!p.on || p.t >= 1) continue;
        const y = PY + lerp(16, 0, eback(p.t));
        slab(g, p.x, y, p.w, 9, 3, 0, AMB, WOOD);
        g.fillStyle = rgba(Vb[1], 0.45);
        g.fillRect(p.x, y + 6, p.w, 3);
        if (p.t < 0.6) {
          const r = rng(p.i * 9 + Math.floor(T * 20));
          for (let k = 0; k < 5; k++)
            rect(g, p.x + Math.floor(r() * p.w), PY + 6 - Math.floor(r() * 10 * (1 - p.t)), 1, 1, Vb[9]);
        }
      }
      for (const p of level.lamps) {
        if (!p.on) continue;
        const lx = p.x + p.w - 4;
        g.fillStyle = AMB.a;
        g.fillRect(lx - 2, PY - 22, 6, 6);
        g.fillStyle = AMB.b;
        g.fillRect(lx - 1, PY - 21, 4, 2);
        flame(g, lx + 1, PY - 20, T, lx, 0.5);
      }
      drawSplash(g, frame, PY + 6);
    },
    glow(frame) {
      const { cx, W } = frame;
      const { PY, pad } = level.geometry;
      for (const p of level.planks) {
        if (!p.on) continue;
        const px = p.x + p.w / 2 - cx;
        if (px < -20 || px > W + 20) continue;
        glowAt(frame, px, PY + 1, Math.round(W * 0.03), B.gold, 0.22 * eo(p.t));
      }
      for (const p of level.lamps)
        if (p.on) glowAt(frame, p.x + p.w - 3 - cx, PY - 19, Math.round(W * 0.09), B.gold, 0.42);
      glowAt(frame, pad.x + pad.w / 2 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, cx }) {
      const bank = backdrop?.bank;
      if (!bank) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(bank, Math.round(o), 0);
      X.drawImage(bank, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, cx } = frame;
      const { HOR, PY, pad } = level.geometry;
      const moon = backdrop?.sky.moon;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, '#5a4f9e', 0.2, 'down');
      mist(frame, cx, PY + 6, 10, '#8a7fd0', 0.16, 3, 71, 0.6);
      mist(frame, cx, PY + 18, 9, '#5a5fa0', 0.16, 5, 72, 0.9);
      mist(frame, cx, H * 0.84, 10, '#3a3f7a', 0.2, 2, 73, 1.2);
      if (moon) soft(frame, moon[0], moon[1], Math.min(W, H) * 0.26, '#b0a6e8', 0.16);
      X.globalCompositeOperation = 'lighter';
      for (const p of level.lamps)
        if (p.on) {
          soft(frame, p.x + p.w - 3 - cx, PY - 19, W * 0.12, AMB.a, 0.12);
          soft(frame, p.x + p.w - 3 - cx, PY + 12, W * 0.06, AMB.a, 0.05);
        }
      soft(frame, pad.x + pad.w / 2 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
