// Ported from kit 2026-11-08: level 9, The big climb (game.js 456-539).
import { rng } from '~/shared/seededRandom';
import { MONTH_ABBREVIATIONS } from '../../../components/months';
import { CHANGES, nounOf } from '../../levelCopy';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, keyWash, mist, rays, shade, soft, stars } from '../atmosphere';
import { BIG_CLIMB_SOUNDS, monthPitch } from '../bigClimbSound';
import { type Declared, declared, glitch, inCone, type Level, landmark, type Play, sound, toast } from '../engine';
import { bush, canopy, grass, monuments, treeSil, vineL } from '../foliage';
import { contextOf, ditherV } from '../kitDither';
import { AMB, B, clamp, DAWN, DAWN_V, eo, GROUND, lerp, MOSS, mixc, NIGHT_V, rgba, TERR, Vb } from '../kitPalette';
import type { Frame, Plat, Tip } from '../level';
import { hazard, jag, masonry, PLATE, padDraw, plating, rock, slab, wrapVine } from '../materials';
import { type G2, rect } from '../paint';
import { digits, digitsWidth } from '../pixelType';
import { drawFlag, RUNNER_GLOW } from '../runner';
import { drawShimmer, type Sky, skyBuild, wrapX } from '../scenery';
import { RW } from '../view';

export interface Stone {
  x: number;
  y: number;
  w: number;
  h: number;
  i: number;
  on: boolean;
  lit: number;
  plat: Plat;
}

export interface PeakStone extends Stone {
  rest: number;
  top: number;
  cur: number;
  lift: number;
  ride: number;
}

export interface ServiceLift {
  x: number;
  w: number;
  top: number;
  cur: number;
  wait: number;
  rides: number;
  state: 'idle' | 'up' | 'top' | 'down';
  plat: Plat;
}

export interface BigClimbLevel extends Level {
  stones: Stone[];
  peak: PeakStone;
  lift: ServiceLift;
  summit: Plat;
  ledge: Plat;
  flag: number;
  counted: number;
}

interface Backdrop {
  sky: Sky;
  far: HTMLCanvasElement;
  back: HTMLCanvasElement;
  canopy: HTMLCanvasElement;
}

const SKY_D = [
  '#1d2153',
  '#2d2a7a',
  '#5b46b8',
  '#927cd7',
  '#fc7988',
  B.o500,
  '#f7b951',
  '#fc7988',
  '#7862c8',
  '#483698',
  '#1d2153',
  '#0d0e2c',
];
const COLD_SKY = ['#0d0e2c', '#1d2153', '#2c1f66', '#483698', '#5b46b8', '#362676', '#1d2153'] as const;
const WALL = 90;
const TALLEST = 24;
const PINK = '#f08aa0';
const STONE_CLEAR = 40;

// Three-letter month under each stone, centred, matching the toasts.
const monthLabel = (G: G2, s: Stone, y: number, col: string) => {
  const name = (MONTH_ABBREVIATIONS[s.i] ?? '').toUpperCase();
  digits(G, name, s.x + Math.round((s.w - digitsWidth(name)) / 2), y, 1, col);
};

const stoneAt = (x: number, y: number): Stone => {
  const plat = { x, w: 0, y };
  return { x, y, w: 0, h: 0, i: 0, on: false, lit: 0, plat };
};

const markOf = (s: Stone, text: string) => ({
  id: `month-${s.i}`,
  text,
  x: s.x + s.w / 2,
  y: s.y,
  top: s.y - STONE_CLEAR,
  reach: s.w / 2,
});

const standingOn = (play: Play, x: number, w: number, y: number) => {
  const ch = play.runner;
  return !ch.air && Math.abs(ch.y - y) < 1 && ch.x > x - 6 && ch.x < x + w + 6;
};

export const bigClimb = (
  story: Pick<StoryLevel, 'id' | 'name' | 'months' | 'noun'> & Partial<Pick<StoryLevel, 'hud'>>,
): Declared<BigClimbLevel> => {
  const monthly = story.months ?? [];
  const changes = (count: number) => `${count} ${nounOf(count, story.noun ?? CHANGES)}`;
  const monthSaid = (i: number, said: (count: number) => string) => {
    const count = monthly[i] ?? 0;
    const month = MONTH_ABBREVIATIONS[i] ?? '';
    return count > 0 ? `${month} · ${said(count)}` : month;
  };
  const most = Math.max(0, ...monthly);
  const peakIndex = monthly.indexOf(most);
  const scale = Math.min(1, TALLEST / Math.max(1, most));
  let backdrop: Backdrop | null = null;
  const level: BigClimbLevel = declared({
    id: story.id,
    kitId: 9,
    name: story.name,
    moteN: 1,
    ambient: BIG_CLIMB_SOUNDS.ambient,
    layer: BIG_CLIMB_SOUNDS.thinAir,
    layerShare: 0,
    stones: [],
    peak: { ...stoneAt(0, 0), rest: 0, top: 0, cur: 0, lift: 0, ride: 0 },
    lift: { x: 0, w: 0, top: 0, cur: 0, wait: 0, rides: 0, state: 'idle', plat: { x: 0, w: 0, y: 0 } },
    summit: { x: 0, w: 0, y: 0 },
    ledge: { x: 0, w: 0, y: 0 },
    flag: 0,
    counted: 0,
    layout(H) {
      const LW = Math.max(760, Math.round(RW * 1.1));
      const LH = Math.max(Math.round(H * 2.45), 860);
      const PY = LH - Math.round(H * 0.12);
      const plats: Plat[] = [
        { x: WALL, w: LW - WALL * 2, y: PY, g: true },
        { x: 0, w: WALL, y: 0, solid: true },
      ];
      const stones: Stone[] = [];
      const LIFT = Math.round(most * scale * 2.2);
      let x = Math.round(LW * 0.3);
      let y = PY - 36;
      let dir = 1;
      for (let i = 0; i < 12; i++) {
        if (i > 0) y -= 32;
        if (i === 4 || i === 8) dir = -dir;
        if (i > 0) x += dir * 56;
        const pk = i === peakIndex;
        const w = pk ? 44 : 38;
        const h = 8 + Math.round((monthly[i] ?? 0) * scale * 1.4);
        const plat = { x, w, y: Math.round(y) };
        const stone: Stone = { x, y: Math.round(y), w, h, i, on: false, lit: 0, plat };
        if (pk) {
          const rest = Math.round(y);
          level.peak = { ...stone, rest, top: rest - LIFT, cur: rest, lift: 0, ride: 0 };
          stones.push(level.peak);
          y -= LIFT;
        } else stones.push(stone);
        plats.push(plat);
      }
      const top = stones[11] as Stone;
      const ex = LW - WALL - 48;
      const summit = { x: top.x + top.w + 16, w: 0, y: top.y - 8 };
      summit.w = ex - 6 - summit.x;
      plats.push({ x: summit.x - 10, w: summit.w + 10, y: summit.y, g: true });
      const pad = { x: ex - 46, w: 30, y: summit.y };
      const s9 = stones[9] as Stone;
      const ledge = { x: s9.x - 110, w: 30, y: s9.y - 6 };
      plats.push(ledge);
      const lift: ServiceLift = {
        x: ex,
        w: 38,
        top: summit.y,
        cur: PY,
        wait: 0,
        rides: 0,
        state: 'idle',
        plat: { x: ex, w: 38, y: PY, g: true },
      };
      plats.push(lift.plat);
      const tips: Tip<Play>[] = [
        {
          id: 'lift',
          x: lift.x + 19,
          y: PY - 62,
          key: '',
          touchKey: '',
          text: 'Service lift · the quick way up',
          done: () => level.lift.rides > 0,
        },
      ];
      level.stones = stones;
      level.summit = summit;
      level.ledge = ledge;
      level.lift = lift;
      level.flag = 0;
      level.counted = 0;
      return {
        LW,
        LH,
        HOR: 0,
        PY,
        spawn: { x: 380, y: PY },
        plats,
        pad,
        padRun: { x0: summit.x - 6, x1: pad.x, y: summit.y },
        collectible: { x: ledge.x + 15, y: ledge.y - 13, ledgeY: ledge.y, seed: 0, got: false, seen: 0, i: 0 },
        emit: [
          { x: LW * 0.5, y: summit.y - 40, r: LW * 0.4, rate: 2, c: DAWN.a },
          { x: LW * 0.5, y: PY - 60, r: LW * 0.3, rate: 0.4, c: '#8ec8c0' },
          { x: pad.x + 15, y: summit.y - 6, r: 12, rate: 1.1, c: DAWN.b },
        ],
        tips: tips as Tip[],
        xmax: lift.x + lift.w - 8,
      };
    },
    build(canvasOf, view) {
      const { W, H } = view;
      const { LW, LH, PY, pad } = level.geometry;
      const SKH = Math.round(H + (LH - H) * 0.5);
      const sky = skyBuild(canvasOf, level.kitId, W, SKY_D, SKH, null, [
        Math.round(W * 0.3),
        Math.round(SKH * 0.47),
        Math.round(Math.min(W, H) * 0.07),
      ]);
      {
        const cold = ditherV(canvasOf, W, SKH, COLD_SKY, 8, 2);
        const g = contextOf(sky.sky);
        const steps = 9;
        const sh = Math.ceil(SKH / steps);
        const edge = (i: number) => W * (0.42 + (0.5 * i) / (steps - 1));
        for (let i = 0; i < steps; i++) {
          const sx = Math.round(edge(i));
          g.drawImage(cold, sx, i * sh, W - sx, sh, sx, i * sh, W - sx, sh);
        }
        for (const s of sky.stars) if (s.x < edge(Math.floor(s.y / sh))) s.y = -10;
      }
      const FH = Math.round(H * 0.5);
      const far = canvasOf(W * 2, FH);
      const F = contextOf(far);
      const rr = rng(61);
      monuments(
        F,
        0,
        W * 2,
        Math.round(FH * 0.55),
        FH * 0.42,
        882,
        mixc('#3a2d5e', DAWN.c, 0.42),
        mixc(DAWN.c, '#ffffff', 0.3),
      );
      let ridge = FH * 0.15;
      for (let x = 0; x < W * 2; x += 2) {
        ridge = clamp(ridge + (rr() - 0.5) * 3, FH * 0.06, FH * 0.3);
        rect(F, x, FH * 0.55 - ridge, 2, ridge + 1, mixc(Vb[3], DAWN.c, 0.35));
      }
      for (let x = 0; x < W * 2; x += 16 + Math.floor(rr() * 30))
        treeSil(F, x, FH * 0.55, 6 + Math.floor(rr() * 10), 700 + x, mixc(Vb[3], DAWN.c, 0.45));
      F.drawImage(
        ditherV(
          canvasOf,
          W * 2,
          Math.round(FH * 0.45) + 1,
          [mixc(DAWN.c, Vb[4], 0.55), mixc(Vb[4], DAWN.c, 0.25), Vb[3], Vb[2]],
          8,
        ),
        0,
        Math.round(FH * 0.55),
      );
      for (let x = 0; x < W * 2; x += 2) {
        const h2 = 2 + Math.floor(rr() * 5);
        rect(F, x, Math.round(FH * 0.55) - h2, 2, h2 + 1, mixc(DAWN.c, Vb[4], 0.55));
      }
      const Hb = Math.round(LH * 0.6);
      const back = canvasOf(W * 2, Hb);
      {
        const BG = contextOf(back);
        rock(BG, 0, 16, W * 2, Hb - 16, 89, { base: Vb[0], lite: Vb[1], dark: '#050518', moss: 0.05 });
        jag(BG, 0, W * 2, 16, 14, 90, Vb[0], false);
        const rb = rng(86);
        for (let i = 0; i < 40; i++)
          vineL(BG, Math.floor(rb() * W * 2), 16 + Math.floor(rb() * Hb * 0.5), 10 + Math.floor(rb() * 30), 300 + i, {
            o: '#06071a',
            d: '#0a0d24',
            m: '#10152e',
            l: '#161c3a',
            t: '#161c3a',
          });
        for (let x = 0; x < W * 2; x += 18 + Math.floor(rb() * 30))
          bush(
            BG,
            x,
            20 + Math.floor(rb() * 14),
            16 + Math.floor(rb() * 18),
            8 + Math.floor(rb() * 8),
            320 + x,
            { o: '#06071a', d: '#0b0e26', m: '#121832', l: '#1a2242', t: '#1a2242' },
            0.4,
          );
      }
      const mid = canvasOf(LW, LH);
      const G = contextOf(mid);
      gorgeWalls(G, LW, LH);
      const rs = rng(96);
      for (let k = 0; k < 9; k++) {
        const y = Math.round(LH * (0.08 + k * 0.1));
        const side = k % 2;
        const w = 24 + Math.floor(rs() * 30);
        const x = side ? LW - WALL - w + 6 : 84;
        rock(G, x, y, w, 10 + Math.floor(rs() * 8), 100 + k, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.2 });
        jag(G, x, x + w, y + 10, 6, 101 + k, Vb[1]);
        const lit = 1 - y / LH;
        const V = y < LH * 0.45 ? DAWN_V : NIGHT_V;
        bush(G, x + 2, y + 1, w - 4, 8, 110 + k, V, 0.5 + lit * 0.5);
        if (rs() < 0.6) vineL(G, x + Math.floor(rs() * w), y + 10, 10 + Math.floor(rs() * 20), 120 + k, V);
      }
      for (let i = 0; i < 10; i++) {
        vineL(G, 2 + Math.floor(rs() * 80), Math.floor(rs() * LH * 0.9), 12 + Math.floor(rs() * 30), 130 + i, NIGHT_V);
        vineL(
          G,
          LW - 88 + Math.floor(rs() * 80),
          Math.floor(rs() * LH * 0.9),
          12 + Math.floor(rs() * 30),
          140 + i,
          NIGHT_V,
        );
      }
      slab(G, WALL, PY, LW - WALL * 2, LH - PY, 4, 0, AMB, TERR);
      masonry(G, WALL, PY + 4, LW - WALL * 2, LH - PY - 4, 97, {
        base: Vb[3],
        dark: Vb[2],
        lite: Vb[4],
        moss: MOSS[0],
      });
      rect(G, WALL, PY, LW - WALL * 2, 1, Vb[7]);
      grass(G, 94, LW - 94, PY, 98, NIGHT_V, 0.5, '#b3ade2');
      for (let x = 100; x < LW - 100; x += 28 + Math.floor(rs() * 30))
        bush(G, x, PY, 12 + Math.floor(rs() * 16), 6 + Math.floor(rs() * 8), 150 + x, NIGHT_V, 0.6);
      for (const s of level.stones) {
        if (s === level.peak) {
          liftTrack(G, level.peak);
          continue;
        }
        const V = s.y < LH * 0.45 ? DAWN_V : NIGHT_V;
        slab(G, s.x, s.y, s.w, s.h, 3, 0.08, DAWN);
        rect(G, s.x + 1, s.y + 3, s.w - 2, s.h - 3, mixc(Vb[5], DAWN.c, 0.1));
        rect(G, s.x + 1, s.y + 3, 1, s.h - 3, Vb[7]);
        rect(G, s.x + s.w - 3, s.y + 3, 2, s.h - 3, Vb[4]);
        rect(G, s.x, s.y, s.w, 1, mixc(Vb[9], DAWN.a, 0.4));
        const left = s.x < LW * 0.5;
        rock(G, left ? s.x - 14 : s.x + s.w - 2, s.y + 2, 16, s.h + 6, 160 + s.i, {
          base: Vb[1],
          lite: Vb[3],
          dark: Vb[0],
          moss: 0.2,
        });
        grass(G, s.x + 2, s.x + s.w - 2, s.y, 170 + s.i, V, 0.5, null);
        monthLabel(G, s, s.y + s.h + 3, Vb[6]);
      }
      liftShaft(G, level.lift, PY);
      const Sm = level.summit;
      const deep = Math.round(LH * 0.2);
      rock(G, Sm.x - 10, Sm.y + 6, Sm.w + 10, deep, 230, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.12 });
      jag(G, Sm.x - 10, Sm.x + Sm.w, Sm.y + 6 + deep, 16, 231, Vb[1]);
      {
        let a = 10;
        for (let y = Sm.y + 6; y < Sm.y + 6 + LH * 0.2; y += 2) {
          const r = rng(232 + y);
          a = clamp(a + (r() - 0.5) * 6, 2, 24);
          rect(G, Sm.x - 10 - a, y, a + 2, 2, Vb[1]);
        }
      }
      const rv = rng(233);
      for (let i = 0; i < 8; i++)
        vineL(
          G,
          Sm.x - 6 + Math.floor(rv() * Sm.w),
          Sm.y + 8 + Math.floor(rv() * LH * 0.1),
          10 + Math.floor(rv() * 26),
          240 + i,
          DAWN_V,
        );
      slab(G, Sm.x - 10, Sm.y, Sm.w + 10, LH * 0.06, 4, 0.2, DAWN, TERR);
      masonry(G, Sm.x - 10, Sm.y + 4, Sm.w + 10, LH * 0.06 - 4, 99, {
        base: Vb[3],
        dark: Vb[2],
        lite: Vb[4],
        moss: MOSS[1],
      });
      rect(G, Sm.x - 10, Sm.y, Sm.w + 10, 1, mixc(Vb[8], DAWN.a, 0.5));
      grass(G, Sm.x - 6, Sm.x + Sm.w - 4, Sm.y, 201, DAWN_V, 0.6, PINK);
      for (let x = Sm.x; x < pad.x - 20; x += 26) bush(G, x, Sm.y, 14, 7, 210 + x, DAWN_V, 1);
      padDraw(G, pad.x, Sm.y, pad.w);
      const ld = level.ledge;
      slab(G, ld.x, ld.y, ld.w, 8, 2, 0.1, DAWN, GROUND);
      rect(G, ld.x, ld.y, ld.w, 1, Vb[9]);
      rock(G, ld.x - 16, ld.y + 2, 20, 10, 220, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.2 });
      grass(G, ld.x + 2, ld.x + ld.w - 2, ld.y, 221, DAWN_V, 0.5);
      keyWash(mid, sky.wash, 0.14);
      const cover = canvasOf(W * 2, H);
      const shadow = { o: '#08060f', d: '#0a0814', m: '#0d0a18', l: '#100c1c', t: '#100c1c' };
      canopy(contextOf(cover), 0, W * 2, H * 0.1, 950, shadow, { o: '#08060f', d: '#0a0814', m: '#0d0a18' });
      backdrop = { sky, far, back, canopy: cover };
      return { mid, horizon: sky.horizon, wash: sky.wash };
    },
    step(dt, play) {
      const ch = play.runner;
      const pk = level.peak;
      {
        const prev = pk.cur;
        const standing = standingOn(play, pk.x, pk.w, pk.cur);
        if (standing && pk.lift < 1) {
          pk.ride += dt;
          if (pk.ride > 0.4) {
            if (pk.lift === 0) {
              glitch(play, 1);
              toast(play, `${MONTH_ABBREVIATIONS[pk.i]} · rising`);
              sound(play, BIG_CLIMB_SOUNDS.rising);
            }
            pk.lift = Math.min(1, pk.lift + dt * (40 / Math.max(1, pk.rest - pk.top)));
          }
        }
        pk.cur = Math.round(lerp(pk.rest, pk.top, eo(pk.lift)));
        pk.plat.y = pk.cur;
        if (standing && pk.cur !== prev) ch.y = pk.cur;
        pk.y = pk.cur;
        if (pk.lift >= 1 && !pk.on) {
          pk.on = true;
          glitch(play, 3);
          landmark(
            play,
            markOf(
              pk,
              monthSaid(pk.i, () => (story.hud?.sample ? 'its peak' : 'your peak')),
            ),
          );
          sound(play, BIG_CLIMB_SOUNDS.peak);
          level.done = true;
        }
      }
      const E = level.lift;
      const inCage = ch.x > E.x + 4 && ch.x < E.x + E.w - 4;
      const aboard = inCage && !ch.air && Math.abs(ch.y - E.cur) < 1;
      if (E.state === 'idle' || E.state === 'down') {
        if (aboard) {
          E.wait += dt;
          if (E.wait > 0.5) {
            E.state = 'up';
            E.wait = 0;
            E.rides++;
            if (E.rides === 1) {
              glitch(play, 1);
              toast(play, 'Service lift · rising');
            }
            sound(play, BIG_CLIMB_SOUNDS.lift);
          }
        } else E.wait = 0;
        if (E.state === 'down') {
          E.cur = Math.min(level.geometry.PY, E.cur + dt * 40);
          E.plat.y = E.cur;
          if (aboard) ch.y = E.cur;
          if (E.cur >= level.geometry.PY) E.state = 'idle';
        }
      } else if (E.state === 'top') {
        E.wait = aboard ? 0 : E.wait + dt;
        if (E.wait > 1) {
          E.state = 'down';
          E.wait = 0;
        }
      } else {
        E.cur = Math.max(E.top, E.cur - dt * 64);
        E.plat.y = E.cur;
        if (inCage && !ch.air) ch.y = E.cur;
        for (const s of level.stones)
          if (!s.on && s !== pk && s.y >= E.cur) {
            s.on = true;
            landmark(play, markOf(s, monthSaid(s.i, changes)));
            sound(play, BIG_CLIMB_SOUNDS.stone, monthPitch(s.i));
          }
        if (pk.lift < 1 && pk.top >= E.cur - 10) pk.lift = 1;
        if (E.cur <= E.top) {
          E.state = 'top';
          if (E.rides === 1) {
            toast(play, 'Summit');
            sound(play, BIG_CLIMB_SOUNDS.summit);
          }
        }
      }
      for (const s of level.stones) {
        if (s === pk) continue;
        if (!s.on && (standingOn(play, s.x, s.w, s.y) || inCone(play, s.x + s.w / 2, s.y - 4))) {
          s.on = true;
          landmark(play, markOf(s, monthSaid(s.i, changes)));
          sound(play, BIG_CLIMB_SOUNDS.stone, monthPitch(s.i));
        }
        if (s.on) s.lit = Math.min(1, s.lit + dt * 1.6);
      }
      if (pk.on) pk.lit = Math.min(1, pk.lit + dt * 1.6);
      level.counted = level.stones.filter((s) => s.on).length;
      if (pk.on) level.flag = Math.min(1, level.flag + dt * 1.2);
      const foot = level.geometry.spawn.y;
      level.layerShare = Math.round(clamp((foot - ch.y) / Math.max(1, foot - level.summit.y)) * 20) / 20;
    },
    back(frame) {
      if (!backdrop) return;
      const { X, W, H, cx, cy } = frame;
      const { LH } = level.geometry;
      X.drawImage(backdrop.sky.sky, 0, Math.round(-cy * 0.5));
      drawShimmer(frame, backdrop.sky.shm, cx, cy);
      stars(frame, backdrop.sky.stars, cy * 0.5);
      const FH = backdrop.far.height;
      const fy = Math.round(LH * 0.42 - cy * 0.72) - Math.round(FH * 0.55);
      const fo = wrapX(-cx * 0.1, W * 2);
      X.drawImage(backdrop.far, Math.round(fo), fy);
      X.drawImage(backdrop.far, Math.round(fo + W * 2), fy);
      if (fy + FH < H) {
        X.fillStyle = Vb[2];
        X.fillRect(0, fy + FH, W, H - fy - FH);
      }
      const Hb = backdrop.back.height;
      const by = Math.round(LH * 0.42 - cy * 0.62);
      const bo = wrapX(-cx * 0.5, W * 2);
      X.drawImage(backdrop.back, Math.round(bo), by);
      X.drawImage(backdrop.back, Math.round(bo + W * 2), by);
      if (by + Hb < H) {
        X.fillStyle = Vb[0];
        X.fillRect(0, by + Hb, W, H - by - Hb);
      }
    },
    live(G: G2, frame: Frame<Play>) {
      const { T } = frame;
      {
        const E = level.lift;
        const y = E.cur;
        const run = E.state === 'up' || E.state === 'down';
        slab(G, E.x, y, E.w, 6, 2, 0.1, AMB, GROUND);
        rect(G, E.x, y, E.w, 1, run ? B.gold : Vb[8]);
        for (const fx of [E.x, E.x + E.w - 3]) {
          rect(G, fx, y - 40, 3, 40, Vb[3]);
          rect(G, fx + 1, y - 40, 1, 40, Vb[5]);
        }
        rect(G, E.x - 2, y - 44, E.w + 4, 4, Vb[3]);
        rect(G, E.x + E.w / 2 - 3, y - 40, 6, 2, run ? B.sand : Vb[6]);
        for (let k = 0; k < 4; k++) rect(G, E.x + 4 + k * Math.round((E.w - 8) / 3), y + 1, 1, 1, run ? B.gold : Vb[7]);
        if (run) {
          const r = rng(Math.floor(T * 20));
          for (let k = 0; k < 4; k++)
            rect(G, E.x + Math.floor(r() * E.w), y + 7 + Math.floor(r() * 5), 1, 1, k % 2 ? B.gold : B.sand);
        }
      }
      const pk = level.peak;
      const act = pk.lift > 0 && pk.lift < 1;
      const y = pk.cur;
      slab(G, pk.x, y, pk.w, pk.h, 3, 0.3, DAWN);
      rect(G, pk.x + 1, y + 3, pk.w - 2, pk.h - 3, mixc(Vb[5], DAWN.c, 0.3));
      rect(G, pk.x + 1, y + 3, 1, pk.h - 3, Vb[7]);
      rect(G, pk.x + pk.w - 3, y + 3, 2, pk.h - 3, Vb[4]);
      rect(G, pk.x, y, pk.w, 1, mixc(Vb[9], B.o400, 0.4 + 0.6 * pk.lift));
      const n = Math.round(pk.lift * most);
      digits(
        G,
        String(n).padStart(2, '0'),
        pk.x + pk.w / 2 - 4,
        y + Math.max(3, pk.h / 2 - 3),
        1,
        act ? B.o300 : pk.on ? B.o400 : Vb[8],
      );
      if (act) {
        for (const rx of [pk.x - 6, pk.x + pk.w + 2])
          rect(G, rx + 1, pk.top - 6, 2, y - pk.top + 6, mixc(Vb[3], B.o400, 0.6 + 0.4 * Math.sin(T * 12)));
        const r = rng(Math.floor(T * 20));
        for (let k = 0; k < 5; k++)
          rect(G, pk.x + Math.floor(r() * pk.w), y + pk.h + Math.floor(r() * 6), 1, 1, k % 2 ? B.o300 : B.sand);
        rect(G, pk.x - 6, y + pk.h + 2, pk.w + 12, 1, rgba(B.o400, 0.5));
      }
      for (const s of level.stones) {
        const t = eo(s.lit);
        if (t <= 0) continue;
        const key = s === pk ? B.o400 : B.sand;
        rect(G, s.x, s.y, s.w, 1, mixc(Vb[9], s === pk ? B.o500 : B.sand, t));
        rect(G, s.x + 1, s.y + 1, s.w - 2, 2, rgba(key, 0.5 * t));
        if (s !== pk) monthLabel(G, s, s.y + s.h + 3, mixc(Vb[6], key, t));
      }
      // The peak's only label, riding under the stone as it lifts.
      monthLabel(G, pk, y + pk.h + 3, mixc(Vb[6], B.o400, eo(pk.lit)));
      drawFlag(G, pk.x + pk.w - 8, pk.y, level.flag, T);
    },
    glow(frame) {
      const { W, cx, cy } = frame;
      const pk = level.peak;
      for (const s of level.stones) {
        const t = eo(s.lit);
        if (t > 0)
          glowAt(
            frame,
            s.x + s.w / 2 - cx,
            s.y - cy + 2,
            s === pk ? Math.round(W * 0.08) : 12,
            s === pk ? B.o500 : B.sand,
            0.45 * t,
          );
      }
      if (pk.lift > 0 && pk.lift < 1)
        glowAt(frame, pk.x + pk.w / 2 - cx, pk.cur - cy + pk.h, Math.round(W * 0.05), B.o400, 0.35);
      const E = level.lift;
      const run = E.state === 'up' || E.state === 'down';
      glowAt(
        frame,
        E.x + E.w / 2 - cx,
        E.cur - cy - 40,
        Math.round(W * 0.04),
        run ? B.gold : B.sand,
        run ? 0.35 : 0.14,
      );
      const sun = backdrop?.sky.sun;
      if (sun) glowAt(frame, sun[0], sun[1] - cy * 0.5, Math.round(W * 0.24), DAWN.b, 0.3);
      const { pad } = level.geometry;
      glowAt(frame, pad.x + pad.w / 2 - cx, pad.y - cy + 2, Math.round(W * 0.04), DAWN.b, 0.2);
    },
    fg({ X, W, H, cx, cy }) {
      if (!backdrop) return;
      const hi = clamp(1 - cy / (level.geometry.LH - H));
      if (hi > 0.5) {
        const o = wrapX(-cx * 1.4, W * 2);
        X.globalAlpha = (hi - 0.5) * 2;
        X.drawImage(backdrop.canopy, Math.round(o), 0);
        X.drawImage(backdrop.canopy, Math.round(o + W * 2), 0);
        X.globalAlpha = 1;
      }
      X.fillStyle = Vb[0];
      const px = Math.round(-cx * 1.3) - 30;
      X.fillRect(px, 0, 40, H);
      X.fillRect(px + Math.round(level.geometry.LW * 1.3) + 10, 0, 40, H);
    },
    atm(frame) {
      const { X, W, H, T, cx, cy } = frame;
      const { LH, pad } = level.geometry;
      const hi = clamp(1 - cy / (LH - H));
      shade(frame, 0, 0, W, H, '#0d0e2c', 0.4 * (1 - hi), 'down');
      mist(frame, cx, H * 0.9 - cy * 0.2, H * 0.09, '#4a4f8e', 0.2 * (1 - hi * 0.5), 2, 97, 0.5);
      const sun = backdrop?.sky.sun;
      if (sun) {
        const [sx, sy] = sun;
        const y = sy - cy * 0.5;
        mist(frame, cx, H * 0.55, H * 0.1, '#f0c6a0', 0.24 * hi, 4, 98, 0.5);
        mist(frame, cx, H * 0.7, H * 0.1, '#b58aa0', 0.22 * hi, 3, 99, 0.7);
        shade(frame, 0, 0, W, H * 0.3, '#e8a070', 0.16 * hi, 'down');
        soft(frame, sx, y, W * 0.3, DAWN.b, 0.22 * hi);
        rays(frame, sx, y, W * 0.9, DAWN.a, 0.08 * hi, 9, Math.PI * 0.9, Math.PI / 2 + Math.sin(T * 0.05) * 0.05);
      }
      X.globalCompositeOperation = 'lighter';
      const pk = level.peak;
      if (pk.on) soft(frame, pk.x + pk.w / 2 - cx, pk.y - cy - 10, W * 0.1, RUNNER_GLOW, 0.1);
      soft(frame, pad.x + pad.w / 2 - cx, pad.y - cy, W * 0.06, DAWN.b, 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};

const gorgeWalls = (G: G2, LW: number, LH: number) => {
  rock(G, 0, 0, WALL, LH, 91, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.16 });
  rock(G, LW - WALL, 0, WALL, LH, 92, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.12 });
  plating(G, LW - WALL, Math.round(LH * 0.35), WALL, Math.round(LH * 0.3), 93, PLATE);
  wrapVine(G, LW - WALL, LH * 0.35, WALL, LH * 0.3, 94, NIGHT_V);
  plating(G, 0, Math.round(LH * 0.62), WALL, Math.round(LH * 0.18), 96, PLATE);
  let a = 6;
  for (let y = 0; y < LH; y += 2) {
    const r = rng(95 + y);
    a = clamp(a + (r() - 0.5) * 6, 2, 16);
    rect(G, WALL, y, a, 2, Vb[1]);
    rect(G, LW - WALL - a, y, 2 + a, 2, Vb[1]);
    if (r() < 0.08) rect(G, WALL + a, y, 1, 1, MOSS[1]);
  }
};

const liftTrack = (G: G2, s: PeakStone) => {
  for (const rx of [s.x - 6, s.x + s.w + 2]) {
    rect(G, rx, s.top - 6, 4, s.rest - s.top + s.h + 8, Vb[1]);
    rect(G, rx + 1, s.top - 6, 2, s.rest - s.top + s.h + 8, Vb[3]);
    for (let yy = s.top; yy < s.rest + s.h; yy += 6) rect(G, rx, yy, 4, 1, Vb[0]);
    rect(G, rx - 2, s.top - 8, 8, 3, Vb[4]);
    rect(G, rx - 2, s.rest + s.h + 3, 8, 3, Vb[4]);
  }
};

const liftShaft = (G: G2, E: ServiceLift, PY: number) => {
  const sx = E.x - 6;
  const sw = E.w + 12;
  rect(G, sx, E.top - 30, sw, PY - E.top + 30, Vb[0]);
  for (let yy = E.top - 26; yy < PY; yy += 8) rect(G, sx + 2, yy, sw - 4, 1, Vb[1]);
  for (const rx of [sx + 1, sx + sw - 4]) {
    rect(G, rx, E.top - 30, 3, PY - E.top + 30, Vb[3]);
    for (let yy = E.top - 24; yy < PY; yy += 12) rect(G, rx - 1, yy, 5, 2, Vb[4]);
  }
  hazard(G, sx - 4, PY - 3, sw + 8, 3, B.gold, Vb[1]);
  rect(G, sx - 14, PY - 44, 8, 12, Vb[2]);
  rect(G, sx - 13, PY - 43, 6, 10, '#07081e');
  rect(G, sx - 11, PY - 41, 2, 2, B.gold);
  digits(G, 'LIFT', sx + sw / 2 - 8, E.top - 40, 1, Vb[7]);
  digits(G, 'LIFT', sx + sw / 2 - 8, PY - 54, 1, Vb[7]);
  rect(G, sx - 2, E.top - 32, sw + 4, 2, Vb[4]);
};
