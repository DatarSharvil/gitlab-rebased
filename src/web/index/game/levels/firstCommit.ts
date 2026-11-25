// Ported from kit 2026-11-08: level 2, First commit (game.js 361-409).
import { rng } from '~/shared/seededRandom';
import type { StoryLevel } from '../../storyLevels';
import { beam, glowAt, mist, shade, soft, stars } from '../atmosphere';
import { glitch, type Level, type Play, sound, toast } from '../engine';
import { FIRST_COMMIT_SOUNDS } from '../firstCommitSound';
import { bush, grass } from '../foliage';
import { contextOf } from '../kitDither';
import { AMB, B, COLD, eo, GROUND, mixc, NIGHT_V, rgba, TRK_N, Vb } from '../kitPalette';
import type { Frame, LevelGeometry } from '../level';
import { FIRE_V, flame, PLATE, padDraw, plating, rock, slab, wrapVine } from '../materials';
import { type G2, rect } from '../paint';
import { digits, drawGlyph } from '../pixelType';
import {
  cliff,
  drawFar,
  drawShimmer,
  type Far,
  farPlanes,
  growth,
  ledge,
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

interface Block {
  x: number;
  w: number;
  h: number;
}

export interface FirstCommitStations {
  outcrop: Block;
  ledge: Block;
  mono: { x: number; w: number; y1: number };
  cairn: number;
  stone: Block;
  pylon: number;
}

export interface FirstCommitLevel extends Level {
  stations: FirstCommitStations;
  date: string;
  traced: boolean;
  lit: number;
}

interface Backdrop {
  sky: Sky;
  far: Far;
  bank: HTMLCanvasElement;
}

const SKY_N = ['#0d0e2c', '#1d2153', '#2c1f66', '#483698', '#6a54c0', '#7862c8'] as const;
const HAZE = '#2a2e62';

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

export const firstCommit = (story: Pick<StoryLevel, 'id' | 'name' | 'stone'>): FirstCommitLevel => {
  let backdrop: Backdrop | null = null;
  const level: FirstCommitLevel = {
    id: story.id,
    kitId: 2,
    name: story.name,
    moteN: 0.4,
    ambient: FIRST_COMMIT_SOUNDS.ambient,
    geometry: empty,
    stations: {
      outcrop: { x: 0, w: 0, h: 0 },
      ledge: { x: 0, w: 0, h: 0 },
      mono: { x: 0, w: 0, y1: 0 },
      cairn: 0,
      stone: { x: 0, w: 0, h: 0 },
      pylon: 0,
    },
    date: story.stone ?? '',
    traced: false,
    lit: 0,
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    layout(H) {
      const LW = Math.round(RW * 1.85);
      const HOR = Math.round(H * 0.44);
      const PY = HOR + Math.round(H * 0.15);
      const st = { x: Math.round(LW * 0.3), w: 34, h: 20 };
      const ld = { x: Math.round(LW * 0.47), w: 26, h: 32 };
      const mono = { x: Math.round(LW * 0.66) - 18, w: 36, y1: Math.round(HOR * 0.78) };
      const cairn = mono.x + 18;
      const pad = { x: LW - 60 - 44, w: 30, y: PY };
      level.stations = {
        outcrop: st,
        ledge: ld,
        mono,
        cairn,
        stone: { x: Math.round(LW * 0.74), w: 16, h: 58 },
        pylon: Math.round(LW * 0.4),
      };
      level.traced = false;
      level.lit = 0;
      level.geometry = {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 70, y: PY },
        pad,
        padRun: { x0: pad.x - 150, x1: pad.x, y: PY },
        plats: [
          { x: 36, w: st.x - 36, y: PY, g: true },
          { x: st.x, w: st.w, y: PY - st.h, solid: true },
          { x: st.x + st.w, w: LW - 60 - (st.x + st.w), y: PY, g: true },
          { x: ld.x, w: ld.w, y: PY - ld.h },
        ],
        collectible: { x: ld.x + ld.w / 2, y: PY - ld.h - 13, ledgeY: PY - ld.h, seed: 0, got: false, seen: 0, i: 0 },
        emit: [
          { x: cairn, y: PY - 20, r: 10, rate: 0.5, c: Vb[10] },
          { x: LW * 0.2, y: PY - 30, r: 60, rate: 0.3, c: '#8ec8c0' },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
        ],
      };
    },
    build(canvasOf, view) {
      const { W, H } = view;
      const { LW, HOR, PY, pad } = level.geometry;
      const { outcrop: st, ledge: ld, mono: M, cairn, stone: St, pylon } = level.stations;
      const V = NIGHT_V;
      const TK = TRK_N;
      const sky = skyBuild(
        canvasOf,
        level.kitId,
        W,
        SKY_N,
        HOR + 1,
        [Math.round(W * 0.78), Math.round(HOR * 0.26), Math.round(Math.min(W, H) * 0.045)],
        null,
      );
      const far = farPlanes(canvasOf, level.kitId, view, 881, HAZE, HOR, false);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      cliff(g, 0, 36, H, 11, false, V);
      cliff(g, LW - 60, 60, H, 12, true, V);
      overhang(g, 36, 36 + Math.round(LW * 0.26), Math.round(H * 0.16), 13, V, TK);
      overhang(g, Math.round(LW * 0.76), LW - 60, Math.round(H * 0.11), 17, V, TK);
      const stacks = canvasOf(LW, PY + 9);
      const SG = contextOf(stacks);
      const rk = rng(77);
      for (let i = 0; i < 10; i++) {
        const x = Math.round(LW * (0.03 + i * 0.1) + rk() * 30);
        const w = 8 + Math.round(rk() * 16);
        const h = Math.round(H * (0.1 + rk() * 0.3));
        if (i % 3 === 1) plating(SG, x, PY + 8 - h, w, h, 500 + i, PLATE);
        else rock(SG, x, PY + 8 - h, w, h, 500 + i, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.1 });
        bush(
          SG,
          x - 6,
          PY + 8 - h - 2,
          w + 12,
          7,
          540 + i,
          { o: '#07081c', d: '#10142e', m: '#1a2242', l: '#273456', t: '#273456' },
          0.6,
        );
      }
      const under = undergrowth(canvasOf, LW, PY, 99, {
        o: '#090a20',
        d: '#111538',
        m: '#1a2350',
        l: '#263466',
        t: '#324478',
      });
      const sk = (x: number) =>
        Math.abs(x - st.x - 17) < 30 || Math.abs(x - ld.x - 13) < 22 || Math.abs(x - St.x - 8) < 16;
      growth(g, { PY, H }, 19, V, TK, 40, LW - 80, 0.7, sk);
      plating(g, M.x, 0, M.w, M.y1, 107, PLATE);
      wrapVine(g, M.x, 0, M.w, M.y1, 108, V);
      rect(g, M.x + 4, M.y1 - 8, M.w - 8, 2, Vb[0]);
      for (let k = 0; k < 6; k++) rect(g, M.x + 5 + k * 5, M.y1 - 7, 2, 1, k % 2 ? Vb[8] : COLD.a);
      rect(g, M.x + M.w / 2 - 1, M.y1, 2, 3, Vb[9]);
      rect(g, pylon, PY - 30, 3, 30, Vb[2]);
      rect(g, pylon, PY - 30, 1, 30, Vb[4]);
      rect(g, pylon - 5, PY - 26, 13, 10, Vb[1]);
      rect(g, pylon - 4, PY - 25, 11, 8, Vb[0]);
      wrapVine(g, pylon - 1, PY - 30, 5, 30, 351, V);
      rect(g, pylon - 2, PY - 24, 2, 1, COLD.a);
      shore(g, PY, 23, V, 36, LW - 60);
      rock(g, st.x, PY - st.h, st.w, st.h + 10, 61, { base: Vb[2], lite: Vb[4], dark: Vb[1], moss: 0.2 });
      slab(g, st.x, PY - st.h, st.w, 5, 2, 0, COLD, GROUND);
      rect(g, st.x, PY - st.h, st.w, 1, Vb[9]);
      grass(g, st.x + 2, st.x + st.w - 2, PY - st.h, 62, V, 0.6);
      ledge(g, ld.x, PY - ld.h, ld.w, COLD, PY);
      slab(g, St.x, PY - St.h, St.w, St.h, 2);
      rect(g, St.x + 1, PY - St.h + 1, St.w - 2, St.h - 1, Vb[5]);
      rect(g, St.x + St.w - 3, PY - St.h + 1, 2, St.h - 1, Vb[4]);
      rect(g, St.x + 1, PY - St.h + 1, 1, St.h - 1, Vb[7]);
      for (let y = PY - St.h + 6; y < PY - 6; y += 9) rect(g, St.x + 3, y, St.w - 6, 1, Vb[4]);
      drawGlyph(g, 7, St.x + 4, PY - St.h + 8, Vb[9], Vb[8], 0.6);
      rect(g, St.x + St.w + 4, PY - 9, 7, 9, Vb[2]);
      rect(g, St.x + St.w + 3, PY - 10, 9, 2, Vb[4]);
      rect(g, St.x + St.w + 5, PY - 8, 5, 1, Vb[0]);
      for (let k = 0; k < 5; k++) rect(g, cairn - k, PY - 5 + k, k * 2 + 1, 1, k % 2 ? Vb[3] : Vb[4]);
      const fx = Math.round(LW * 0.61);
      for (let k = 0; k < 22; k++) {
        const y = PY - 12 + Math.round(k * 0.42);
        const w = 12 - Math.round(k * 0.2);
        rect(g, fx + k, y, w, 1, k % 5 ? Vb[5] : Vb[4]);
        if (k < 3) rect(g, fx + k, y, w, 1, Vb[8]);
      }
      rect(g, fx, PY - 12, 1, 10, Vb[7]);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, under, stacks, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      backdrop = { sky, far, bank: nearBank(canvasOf, W, H, 37) };
      return { ...built, wat: waterC(canvasOf, view, PY, '#3a2f6e') };
    },
    step(dt, play) {
      const { stone: St, cairn } = level.stations;
      if (!level.traced && Math.abs(play.runner.x - cairn) < 12) {
        level.traced = true;
        glitch(play, 3);
        toast(play, 'First signal traced');
        sound(play, FIRST_COMMIT_SOUNDS.traced);
        level.geometry.emit.push({ x: St.x + St.w + 7, y: level.geometry.PY - 12, r: 4, rate: 1.2, c: AMB.b });
        level.done = true;
      }
      if (level.traced) level.lit = Math.min(1, level.lit + dt * 0.9);
    },
    back(frame) {
      if (!backdrop) return;
      const { X, cx } = frame;
      const { HOR, PY } = level.geometry;
      const { sky, far } = backdrop;
      X.drawImage(sky.sky, 0, 0);
      drawShimmer(frame, sky.shm, cx, 0);
      stars(frame, sky.stars, 0);
      drawFar(frame, far, cx, HOR, PY, sky.horizon);
      const built = level.built;
      if (built?.wat) X.drawImage(built.wat, 0, PY + 8);
      if (built?.stacks) X.drawImage(built.stacks, Math.round(-cx * 0.6), 0);
      if (built?.under) X.drawImage(built.under, Math.round(-cx * 0.8), 0);
    },
    live(g: G2, frame: Frame<Play>) {
      const { T } = frame;
      const { PY } = level.geometry;
      const { mono: M, cairn: bx, stone: St } = level.stations;
      const fl = 0.55 + 0.3 * Math.sin(T * 1.1) + 0.1 * Math.sin(T * 7);
      g.fillStyle = rgba(Vb[11], fl);
      g.fillRect(bx, M.y1 + 2, 1, PY - 6 - M.y1 - 2);
      g.fillStyle = rgba(Vb[11], 0.2);
      g.fillRect(bx - 1, M.y1 + 2, 3, PY - 6 - M.y1 - 2);
      const r = rng(Math.floor(T * 6));
      for (let k = 0; k < 6; k++) if (r() < 0.5) rect(g, M.x + 5 + k * 5, M.y1 - 7, 2, 1, r() < 0.7 ? COLD.b : COLD.a);
      const t = eo(level.lit);
      if (t > 0) {
        rect(g, St.x + 1, PY - St.h + 1, 1, St.h - 1, mixc(Vb[7], B.v100, t));
        rect(g, St.x + 2, PY - St.h + 2, St.w - 4, St.h - 3, rgba(B.v300, 0.25 * t));
        drawGlyph(g, 7, St.x + 4, PY - St.h + 8, B.v100, B.v300, t);
        flame(g, St.x + St.w + 7, PY - 10, T, 5, 0.9, FIRE_V);
        digits(g, level.date, St.x - 10, PY - St.h - 12, 1, mixc(Vb[6], B.v100, t));
      }
    },
    glow(frame) {
      const { W, cx } = frame;
      const { PY, pad } = level.geometry;
      const { cairn, stone: St } = level.stations;
      const bx = cairn - cx;
      glowAt(frame, bx, PY - 6, 10, Vb[11], 0.3);
      glowAt(frame, bx, PY + 14, Math.round(W * 0.04), Vb[10], 0.14);
      const t = eo(level.lit);
      if (t > 0) {
        glowAt(frame, St.x + St.w + 7 - cx, PY - 14, Math.round(W * 0.07), B.v300, 0.45 * t);
        glowAt(frame, St.x + 8 - cx, PY - St.h / 2, Math.round(W * 0.06), B.v300, 0.3 * t);
      }
      glowAt(frame, pad.x + pad.w / 2 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, cx }) {
      if (!backdrop) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(backdrop.bank, Math.round(o), 0);
      X.drawImage(backdrop.bank, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, T, cx } = frame;
      const { HOR, PY, LW, pad } = level.geometry;
      const { mono: M, cairn, stone: St } = level.stations;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, '#4a4f8e', 0.22, 'down');
      mist(frame, cx, PY + 6, 10, '#7a7fc0', 0.18, 3, 61, 0.6);
      mist(frame, cx, PY + 16, 9, '#5a5fa0', 0.16, 5, 62, 0.9);
      mist(frame, cx, H * 0.84, 10, '#3a3f7a', 0.2, 2, 63, 1.2);
      const moon = backdrop?.sky.moon;
      if (moon) soft(frame, moon[0], moon[1], Math.min(W, H) * 0.18, '#9a95d0', 0.14);
      const ovh = H * 0.2;
      shade(frame, 36 - cx, ovh, Math.round(LW * 0.26), H * 0.14, '#06071a', 0.5, 'down');
      shade(frame, Math.round(LW * 0.76) - cx, ovh * 0.65, Math.round(LW * 0.24), H * 0.12, '#06071a', 0.45, 'down');
      X.globalCompositeOperation = 'lighter';
      const bx = cairn - cx;
      beam(frame, bx, M.y1, PY - 4, 8, Vb[11], 0.14 + 0.04 * Math.sin(T * 1.1));
      beam(frame, bx, M.y1, PY - 4, 2.5, Vb[11], 0.18);
      soft(frame, bx, PY - 5, W * 0.05, Vb[10], 0.14);
      const t = eo(level.lit);
      const fx = St.x + St.w + 7 - cx;
      const fl = 0.85 + 0.15 * Math.sin(T * 9);
      if (t > 0) {
        soft(frame, fx, PY - 12, W * 0.16, B.v300, 0.18 * fl * t);
        soft(frame, fx, PY - 12, W * 0.05, B.v100, 0.22 * fl * t);
        soft(frame, fx, PY + 14, W * 0.1, B.v300, 0.06 * fl * t);
      }
      soft(frame, pad.x + pad.w / 2 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
