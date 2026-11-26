// Ported from kit 2026-11-08: level 7, Camp (game.js 643-683).
import { rng } from '~/shared/seededRandom';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, puff, shade, soft, stars } from '../atmosphere';
import { CAMP_SOUNDS } from '../campSound';
import { type Declared, declared, glitch, type Level, landmark, type Play, sound, toast } from '../engine';
import { bush, canopy, grass, vineL } from '../foliage';
import { contextOf } from '../kitDither';
import { AMB, B, eo, GROUND, MOSS, mixc, NIGHT_V, SKY_N2, TERR, TRK_N, Vb } from '../kitPalette';
import type { Frame } from '../level';
import { FIRE_O, flame, jag, lantern, masonry, PLATE, padDraw, plating, rock, slab, wrapVine } from '../materials';
import { type G2, rect } from '../paint';
import { digits, digitsWidth } from '../pixelType';
import { progressPitch } from '../runnerSound';
import {
  cliff,
  drawFar,
  drawShimmer,
  type Far,
  farPlanes,
  growth,
  type Sky,
  skyBuild,
  undergrowth,
  washAll,
  wrapX,
} from '../scenery';
import { RW } from '../view';

export type CampStory = Pick<StoryLevel, 'id' | 'name' | 'objects' | 'sign' | 'signHref' | 'copy'>;

export interface Block {
  i: number;
  q: number;
  r: number;
  lit: number;
  on: boolean;
}

interface Hut {
  x: number;
  w: number;
  h: number;
  roofY: number;
}

interface Ledge {
  x: number;
  w: number;
  h: number;
}

interface Backdrop {
  sky: Sky;
  far: Far;
  fg: HTMLCanvasElement;
}

export interface CampLevel extends Level {
  hut: Hut;
  fire: { x: number; on: boolean; lit: number };
  tent: { x: number };
  ledges: Ledge[];
  board: { x: number; y: number; w: number; h: number; lines: string[] };
  signRead: boolean;
  blocks: Block[];
  litN: number;
  counted: number;
  backdrop: Backdrop | null;
}

const B7 = 7;
const PER_ROW = 12;
const DOOR = 6;
const STAGGER = 0.035;
const SPREAD = 1.6;
const SIGN_CLEAR = 6;

const blockAt = (hut: Hut, PY: number, { q, r }: Block): [number, number] => [
  hut.x + 5 + q * B7,
  PY - 6 - (r + 1) * B7,
];

export const camp = (story: CampStory): Declared<CampLevel> => {
  const count = story.objects?.blocks?.count ?? 0;
  const lit = story.objects?.blocks?.lit ?? 0;
  const lines =
    (story.sign ?? '')
      .normalize('NFD')
      .toUpperCase()
      .replace(/[^A-Z0-9_./ -]/g, '')
      .match(/.{1,20}$|.{0,19}[-_. ]|.{20}/g) ?? [];
  const stagger = Math.min(STAGGER, SPREAD / Math.max(1, lit));
  const per = story.objects?.blocks?.per ?? 1;
  const here = story.copy.counter?.total ?? lit * per;
  const level: CampLevel = declared({
    id: story.id,
    kitId: 7,
    name: story.name,
    moteN: 0.7,
    ambient: CAMP_SOUNDS.ambient,
    hut: { x: 0, w: 0, h: 0, roofY: 0 },
    fire: { x: 0, on: false, lit: 0 },
    tent: { x: 0 },
    ledges: [],
    board: { x: 0, y: 0, w: 0, h: 0, lines },
    signRead: false,
    blocks: [],
    litN: 0,
    counted: 0,
    backdrop: null,
    layout(H) {
      const LW = Math.round(RW * 1.7);
      const HOR = Math.round(H * 0.44);
      const PY = HOR + Math.round(H * 0.17);
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const hut = { x: Math.round(LW * 0.56), w: 13 * 7 + 10, h: Math.ceil(count / PER_ROW) * 7 + 8, roofY: 0 };
      hut.roofY = PY - hut.h - 12;
      level.hut = hut;
      level.fire = { x: hut.x - 40, on: false, lit: 0 };
      level.tent = { x: hut.x + hut.w + 30 };
      level.ledges = [
        { x: Math.round(LW * 0.22), w: 28, h: 22 },
        { x: Math.round(LW * 0.34), w: 26, h: 40 },
      ];
      const w = Math.max(36, ...lines.map((line) => digitsWidth(line) + 5));
      const h = 4 + 6 * Math.max(1, lines.length);
      level.board = { x: hut.x - 50 - w, y: PY - 26 - h, w, h, lines };
      level.signRead = false;
      level.blocks = Array.from({ length: count }, (_, i) => {
        const c = i % PER_ROW;
        return { i, q: c < DOOR ? c : c + 1, r: Math.floor(i / PER_ROW), lit: 0, on: false };
      });
      level.litN = 0;
      level.counted = 0;
      return {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: level.tent.x + 30, x1: pad.x, y: PY },
        plats: [
          { x: 36, w: LW - 96, y: PY, g: true },
          ...level.ledges.map((l) => ({ x: l.x, w: l.w, y: PY - l.h })),
          { x: hut.x - 2, w: hut.w + 4, y: hut.roofY },
        ],
        collectible: {
          x: hut.x + hut.w - 14,
          y: hut.roofY - 13,
          ledgeY: hut.roofY,
          seed: 0,
          got: false,
          seen: 0,
          i: 0,
        },
        emit: [
          { x: level.fire.x, y: PY - 14, r: 5, rate: 0, c: AMB.b },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
        ],
      };
    },
    build(canvasOf, { W, H }) {
      const { LW, LH, HOR, PY, pad } = level.geometry;
      const V = NIGHT_V;
      const sky = skyBuild(
        canvasOf,
        level.kitId,
        W,
        SKY_N2,
        HOR + 1,
        [Math.round(W * 0.74), Math.round(HOR * 0.3), Math.round(Math.min(W, H) * 0.05)],
        null,
      );
      const far = farPlanes(canvasOf, level.kitId, { W, H }, 887, '#3a2e6a', HOR, false);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      cliff(g, 0, 36, LH, 71, false, V);
      cliff(g, LW - 60, 60, LH, 72, true, V);
      const fx = Math.round(LW * 0.46);
      rock(g, fx, PY - H * 0.24, Math.round(LW * 0.42), H * 0.24, 73, {
        base: Vb[1],
        lite: Vb[3],
        dark: Vb[0],
        moss: 0.14,
      });
      jag(g, fx, Math.round(LW * 0.88), PY - H * 0.24, 14, 74, Vb[1], false);
      plating(g, Math.round(LW * 0.74), PY - H * 0.3, 34, H * 0.3, 75, PLATE);
      wrapVine(g, Math.round(LW * 0.74), PY - H * 0.3, 34, H * 0.3, 76, V);
      bush(g, Math.round(LW * 0.47), PY - H * 0.24 + 2, Math.round(LW * 0.4), 16, 735, V, 0.5);
      const rg = rng(77);
      for (let i = 0; i < 8; i++)
        vineL(
          g,
          fx + Math.floor(rg() * LW * 0.4),
          PY - H * 0.24 + Math.floor(rg() * 10),
          10 + Math.floor(rg() * 26),
          700 + i,
          V,
        );
      growth(g, { PY, H }, 78, V, TRK_N, 40, Math.round(LW * 0.5), 0.7, (x) =>
        level.ledges.some((l) => Math.abs(x - l.x - l.w / 2) < 30),
      );
      const under = undergrowth(canvasOf, LW, PY, 79, {
        o: '#090a20',
        d: '#111538',
        m: '#1a2350',
        l: '#263466',
        t: '#324478',
      });
      slab(g, 36, PY, LW - 96, 16, 4, 0.1, AMB, TERR);
      masonry(g, 36, PY + 4, LW - 96, 12, 80, { base: Vb[3], dark: Vb[2], lite: Vb[4], moss: MOSS[0] });
      rect(g, 36, PY, LW - 96, 1, Vb[7]);
      grass(g, 40, LW - 64, PY, 81, V, 0.5, '#b3ade2');
      rock(g, 36, PY + 16, LW - 96, H - PY - 16, 82, { base: Vb[0], lite: Vb[1], dark: '#050518', moss: 0.05 });
      jag(g, 36, LW - 60, PY + 16, 8, 83, Vb[0]);
      for (const l of level.ledges) {
        rock(g, l.x + 3, PY - l.h + 5, l.w - 6, l.h, 710 + l.x, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.2 });
        slab(g, l.x, PY - l.h, l.w, 6, 2, 0, AMB, GROUND);
        rect(g, l.x, PY - l.h, l.w, 1, Vb[8]);
        grass(g, l.x + 2, l.x + l.w - 2, PY - l.h, 711 + l.x, V, 0.5);
      }
      const hu = level.hut;
      rect(g, hu.x - 2, PY - hu.h, hu.w + 4, hu.h, Vb[1]);
      for (const bl of level.blocks) {
        const [x, y] = blockAt(hu, PY, bl);
        rect(g, x, y, B7 - 1, B7 - 1, Vb[2]);
        rect(g, x, y, B7 - 1, 1, Vb[3]);
        rect(g, x, y, 1, B7 - 1, Vb[3]);
        rect(g, x + 1, y + 1, B7 - 3, B7 - 3, Vb[1]);
      }
      const dx = hu.x + 5 + DOOR * B7 - 1;
      rect(g, dx, PY - 24, 8, 24, Vb[0]);
      rect(g, dx + 1, PY - 23, 6, 23, mixc(AMB.d, Vb[0], 0.4));
      for (let y = 0; y < 23; y++) rect(g, dx + 2, PY - 23 + y, 4, 1, mixc(AMB.a, Vb[0], 0.5 + (y / 23) * 0.45));
      for (let i = 0; i < 4; i++) {
        const ry = hu.roofY + i * 3;
        const ex = i * 3;
        rect(g, hu.x - 6 + ex, ry, hu.w + 12 - ex * 2, 3, i % 2 ? Vb[3] : Vb[4]);
        rect(g, hu.x - 6 + ex, ry, hu.w + 12 - ex * 2, 1, Vb[6]);
      }
      rect(g, hu.x + hu.w - 22, hu.roofY - 10, 8, 12, Vb[3]);
      rect(g, hu.x + hu.w - 22, hu.roofY - 10, 8, 1, Vb[6]);
      const bd = level.board;
      rect(g, bd.x + bd.w / 2 - 2, PY - 30, 3, 30, Vb[2]);
      rect(g, bd.x, bd.y, bd.w, bd.h, Vb[2]);
      rect(g, bd.x + 1, bd.y + 1, bd.w - 2, bd.h - 2, Vb[0]);
      for (const [i, line] of bd.lines.entries()) digits(g, line, bd.x + 3, bd.y + 2 + 6 * i, 1, Vb[8]);
      const F = level.fire;
      for (let k = 0; k < 7; k++) rect(g, F.x - 10 + k * 3, PY - 2, 2, 2, k % 2 ? Vb[4] : Vb[5]);
      rect(g, F.x - 5, PY - 4, 4, 2, '#2a1e22');
      rect(g, F.x + 1, PY - 5, 5, 3, '#2a1e22');
      const tn = level.tent;
      for (let y = 0; y < 22; y++) {
        const w = Math.round(y * 1.6);
        rect(g, tn.x - w, PY - 22 + y, w * 2, 1, y % 6 ? Vb[3] : Vb[4]);
      }
      rect(g, tn.x - 2, PY - 10, 4, 10, Vb[0]);
      rect(g, tn.x - 1, PY - 9, 2, 9, mixc(AMB.d, Vb[0], 0.5));
      for (const [cx, cw] of [
        [hu.x + hu.w + 6, 10],
        [hu.x + hu.w + 18, 8],
      ] as const) {
        rect(g, cx, PY - cw, cw, cw, Vb[3]);
        rect(g, cx, PY - cw, cw, 1, Vb[5]);
        rect(g, cx + 2, PY - cw + 2, cw - 4, 1, Vb[2]);
        rect(g, cx + cw / 2 - 1, PY - cw + 2, 1, cw - 3, Vb[2]);
      }
      lantern(g, hu.x - 12, PY, false);
      lantern(g, tn.x + 26, PY, false);
      padDraw(g, pad.x, PY, pad.w);
      const fg = canvasOf(W * 2, H);
      const fgg = contextOf(fg);
      const FGV = { o: '#04040f', d: '#060612', m: '#080816', l: '#0a0a1c', t: '#0a0a1c' };
      for (let k = 0; k < W * 2; k += W * 0.9) canopy(fgg, k + W * 0.2, k + W * 0.7, H * 0.12, 730 + k, FGV, FGV);
      const r = rng(731);
      for (let x = 0; x < W * 2; x += 6) {
        const h = 4 + Math.floor(r() * 10);
        rect(fgg, x, H - h, 4, h, '#04040f');
      }
      level.backdrop = { sky, far, fg };
      const built = { mid, under, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      return built;
    },
    step(dt, play) {
      const ch = play.runner;
      const board = level.board;
      if (!level.signRead && story.sign && ch.x > board.x) {
        level.signRead = true;
        landmark(play, {
          id: 'sign',
          text: story.sign,
          x: board.x + board.w / 2,
          y: level.geometry.PY,
          top: board.y - SIGN_CLEAR,
          reach: board.w / 2,
          ...(story.signHref && { href: story.signHref }),
        });
      }
      const F = level.fire;
      if (!F.on && Math.abs(ch.x - F.x) < 16 && !ch.air) {
        F.on = true;
        glitch(play, 2);
        toast(play, 'Camp made');
        sound(play, CAMP_SOUNDS.fire);
        const smoke = level.geometry.emit[0];
        if (smoke) smoke.rate = 1.4;
      }
      if (!F.on) return;
      F.lit = Math.min(1, F.lit + dt);
      const before = level.litN;
      for (const bl of level.blocks) {
        if (bl.i >= lit) continue;
        if (!bl.on && F.lit * SPREAD - bl.i * stagger > 0) {
          bl.on = true;
          level.litN++;
        }
        if (bl.on) bl.lit = Math.min(1, bl.lit + dt * 2.5);
      }
      level.counted = Math.min(here, level.litN * per);
      if (level.litN > before) sound(play, CAMP_SOUNDS.block, progressPitch(before, lit));
      if (!level.done && level.litN >= lit) {
        level.done = true;
        sound(play, CAMP_SOUNDS.made);
      }
    },
    back(frame) {
      const { X, W, H, cx } = frame;
      const { HOR, PY } = level.geometry;
      const backdrop = level.backdrop;
      if (!backdrop) return;
      X.drawImage(backdrop.sky.sky, 0, 0);
      drawShimmer(frame, backdrop.sky.shm, cx, 0);
      stars(frame, backdrop.sky.stars, 0);
      drawFar(frame, backdrop.far, cx, HOR, PY, backdrop.sky.horizon);
      X.fillStyle = Vb[0];
      X.fillRect(0, PY + 8, W, H);
      if (level.built?.under) X.drawImage(level.built.under, Math.round(-cx * 0.8), 0);
    },
    live(g: G2, { T }: Frame<Play>) {
      const { PY } = level.geometry;
      const hu = level.hut;
      const F = level.fire;
      for (const bl of level.blocks) {
        const t = eo(bl.lit);
        if (t <= 0) continue;
        const [x, y] = blockAt(hu, PY, bl);
        const fl = 0.85 + 0.15 * Math.sin(T * 5 + bl.i);
        rect(g, x + 1, y + 1, B7 - 3, B7 - 3, mixc(Vb[1], B.o500, t * fl));
        rect(g, x + 2, y + 2, B7 - 5, 1, mixc(Vb[1], B.o300, t * fl));
      }
      if (!F.on) return;
      flame(g, F.x - 1, PY - 5, T, 11, 1.3, FIRE_O);
      flame(g, F.x + 3, PY - 5, T + 2, 12, 1, FIRE_O);
      lantern(g, hu.x - 12, PY, true);
      lantern(g, level.tent.x + 26, PY, true);
      flame(g, hu.x - 11, PY - 20, T, 13, 0.5, FIRE_O);
      flame(g, level.tent.x + 27, PY - 20, T + 1, 14, 0.5, FIRE_O);
    },
    glow(frame) {
      const { W, T, cx } = frame;
      const { PY, pad } = level.geometry;
      const hu = level.hut;
      const F = level.fire;
      if (F.on) {
        const t = eo(F.lit);
        const fl = 0.85 + 0.15 * Math.sin(T * 9);
        glowAt(frame, F.x - cx, PY - 8, Math.round(W * 0.1), B.o500, 0.45 * t * fl);
        glowAt(frame, hu.x + hu.w / 2 - cx, PY - 20, Math.round(W * 0.1), B.o500, 0.26 * t);
        glowAt(frame, hu.x - 11 - cx, PY - 19, Math.round(W * 0.05), B.o500, 0.3);
        glowAt(frame, level.tent.x + 27 - cx, PY - 19, Math.round(W * 0.05), B.o500, 0.3);
      }
      glowAt(frame, hu.x + hu.w / 2 - cx, PY - 12, 10, AMB.b, 0.3);
      glowAt(frame, pad.x + pad.w / 2 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, cx }) {
      const fg = level.backdrop?.fg;
      if (!fg) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(fg, Math.round(o), 0);
      X.drawImage(fg, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, T, cx } = frame;
      const { HOR, PY, pad } = level.geometry;
      const hu = level.hut;
      const F = level.fire;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, '#4a3f7e', 0.22, 'down');
      mist(frame, cx, PY - 4, 10, '#6a5f9a', 0.16, 2, 101, 0.6);
      mist(frame, cx, H * 0.9, 10, '#2a2448', 0.2, 2, 102, 1.2);
      const moon = level.backdrop?.sky.moon;
      if (moon) soft(frame, moon[0], moon[1], Math.min(W, H) * 0.2, '#b0a6e8', 0.14);
      X.globalCompositeOperation = 'lighter';
      if (F.on) {
        const t = eo(F.lit);
        const fl = 0.85 + 0.15 * Math.sin(T * 9);
        soft(frame, F.x - cx, PY - 10, W * 0.22, B.o500, 0.18 * t * fl);
        soft(frame, F.x - cx, PY - 10, W * 0.07, B.o300, 0.22 * t * fl);
        soft(frame, hu.x + hu.w / 2 - cx, PY - 16, W * 0.16, B.o500, 0.12 * t);
        for (const sx of [F.x, hu.x + hu.w - 18])
          for (let k = 0; k < 5; k++) {
            const p = (T * 0.25 + k * 0.2) % 1;
            puff(
              frame,
              sx - cx + Math.sin(T + k) * 4 + p * 8,
              PY - 26 - p * 50,
              8 + p * 10,
              5 + p * 6,
              '#8a7fa8',
              0.12 * (1 - p) * t,
            );
          }
      }
      soft(frame, pad.x + pad.w / 2 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
