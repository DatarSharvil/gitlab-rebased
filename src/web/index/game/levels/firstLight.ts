// Ported from kit 2026-11-08: level 6, First light (game.js 593-641).
import { rng } from '~/shared/seededRandom';
import type { Hours, StoryLevel } from '../../storyLevels';
import { glowAt, mist, shade, soft, stars } from '../atmosphere';
import { glitch, type Level, type Play, sound, toast } from '../engine';
import { FIRST_LIGHT_SOUNDS, hourPitch } from '../firstLightSound';
import { bush, canopy, grass } from '../foliage';
import { bay, type CanvasOf, contextOf, ditherV } from '../kitDither';
import { B, clamp, DAWN, DAWN_V, eo, type Foliage, MOSS, mixc, rgba, TERR, TRK_D, type Trunk, Vb } from '../kitPalette';
import type { Frame, LevelGeometry, Plat } from '../level';
import { SPLASH } from '../levelSound';
import { jag, masonry, padDraw, rock, slab } from '../materials';
import { type G2, rect } from '../paint';
import { digits } from '../pixelType';
import { drawFar, drawShimmer, type Far, farPlanes, type Sky, skyBuild, washAll, wrapX } from '../scenery';
import { RW } from '../view';
import { drawSplash, waterFall } from '../water';

export interface Notch {
  i: number;
  x: number;
  y: number;
  lit: number;
  used: boolean;
}

interface Backdrop {
  sky: Sky;
  far: Far;
  cloud: HTMLCanvasElement;
  fgc: HTMLCanvasElement;
}

export interface FirstLightLevel extends Level {
  hours: Hours;
  dial: { x: number; r: number; sweep: number };
  notches: Notch[];
  breaks: { x: number; w: number }[];
  pillar: { x: number; w: number; h: number };
  fallen: Plat;
  posts: number[];
  counted: number;
  backdrop: Backdrop | null;
}

const PARTS: Record<number, string> = { 0: 'Night', 6: 'Morning', 12: 'Afternoon', 18: 'Evening' };

const SKY = ['#0d0e2c', '#1d2153', '#362676', '#5b46b8', '#8a62a8', '#d08a80'];

const HAZE = '#6a4a6e';

const SHADOW_V: Foliage = { o: '#08060f', d: '#0a0814', m: '#0d0a18', l: '#100c1c', t: '#100c1c' };

const SHADOW_TK: Trunk = { o: '#08060f', d: '#0a0814', m: '#0d0a18' };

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

const ring = (g: G2, dial: { x: number }, PY: number, rad: number, col: string, w: number) => {
  for (let a = 0; a <= 180; a += 0.5) {
    const t = (a / 180) * Math.PI;
    rect(g, dial.x + Math.cos(Math.PI - t) * rad, PY - Math.sin(t) * rad, w, w, col);
  }
};

const buildBackdrop = (level: FirstLightLevel, canvasOf: CanvasOf, W: number, H: number): Backdrop => {
  const { HOR, PY } = level.geometry;
  const sky = skyBuild(canvasOf, level.kitId, W, SKY, HOR + 1, null, null);
  const sg = contextOf(sky.sky);
  for (let x = 0; x < W; x += 2)
    if (bay(x, 0) < 0.6) rect(sg, x, HOR - 1 - Math.floor(bay(x + 1, 2) * 4), 2, 1, mixc(DAWN.b, DAWN.a, 0.5));
  const far = farPlanes(canvasOf, level.kitId, { W, H }, 886, HAZE, HOR, false);
  const cloud = ditherV(
    canvasOf,
    W,
    Math.max(1, H - PY - 8),
    [mixc(DAWN.c, Vb[5], 0.5), mixc(DAWN.c, Vb[4], 0.7), Vb[4], Vb[3], Vb[2], Vb[1]],
    8,
    2,
  );
  const fgc = canvasOf(W * 2, H);
  canopy(contextOf(fgc), 0, W * 2, H * 0.1, 660, SHADOW_V, SHADOW_TK);
  return { sky, far, cloud, fgc };
};

const drawTerrace = (level: FirstLightLevel, g: G2, H: number) => {
  const { LW, PY, plats } = level.geometry;
  const { dial, pillar: Pl, fallen: F, posts } = level;
  const V = DAWN_V;
  const deep = Math.round(H * 0.1);
  for (const p of plats) {
    if (!p.g) continue;
    slab(g, p.x, PY, p.w, deep, 4, 0.12, DAWN, TERR);
    masonry(g, p.x, PY + 4, p.w, deep - 4, 620 + p.x, { base: Vb[3], dark: Vb[2], lite: Vb[4], moss: MOSS[0] });
    rect(g, p.x, PY, p.w, 1, Vb[8]);
    jag(g, p.x, p.x + p.w, PY + deep, 10, 621 + p.x, Vb[2]);
    grass(g, p.x + 3, p.x + p.w - 3, PY, 622 + p.x, V, 0.55, '#f08aa0');
  }
  rect(g, 40, PY - 9, LW - 104, 9, Vb[3]);
  rect(g, 40, PY - 9, LW - 104, 1, Vb[6]);
  for (const px of posts) {
    rect(g, px, PY - 20, 3, 20, Vb[3]);
    rect(g, px, PY - 20, 1, 20, Vb[5]);
    rect(g, px - 1, PY - 22, 5, 2, Vb[4]);
  }
  const rg = rng(601);
  for (let x = 44; x < LW - 100; x += 20 + Math.floor(rg() * 34)) {
    if (Math.abs(x - dial.x) < dial.r + 10 || Math.abs(x - Pl.x - 11) < 24) continue;
    bush(g, x, PY - 9, 12 + Math.floor(rg() * 16), 7 + Math.floor(rg() * 8), 630 + x, V, 0.7);
  }
  for (const [px, ph] of [
    [36, Math.round(H * 0.3)],
    [LW - 74, Math.round(H * 0.26)],
  ] as const) {
    slab(g, px, PY - ph, 14, ph, 3, 0.1, DAWN);
    rect(g, px + 1, PY - ph + 1, 12, ph - 1, Vb[5]);
    rect(g, px + 1, PY - ph + 1, 1, ph - 1, Vb[7]);
    rect(g, px + 11, PY - ph + 1, 2, ph - 1, Vb[4]);
    for (let y = PY - ph + 6; y < PY - 4; y += 8) rect(g, px + 3, y, 8, 1, Vb[4]);
    jag(g, px, px + 14, PY - ph, 4, 640 + px, Vb[5], false);
  }
  slab(g, Pl.x, PY - Pl.h, Pl.w, Pl.h, 3, 0.1, DAWN);
  rect(g, Pl.x + 1, PY - Pl.h + 3, Pl.w - 2, Pl.h - 3, Vb[5]);
  rect(g, Pl.x + 1, PY - Pl.h + 3, 1, Pl.h - 3, Vb[7]);
  rect(g, Pl.x + Pl.w - 3, PY - Pl.h + 3, 2, Pl.h - 3, Vb[4]);
  jag(g, Pl.x, Pl.x + Pl.w, PY - Pl.h, 3, 641, Vb[5], false);
  for (let y = PY - Pl.h + 8; y < PY - 4; y += 8) rect(g, Pl.x + 3, y, Pl.w - 6, 1, Vb[4]);
  rect(g, Pl.x, PY - Pl.h, Pl.w, 1, Vb[9]);
  rock(g, F.x - 2, F.y, F.w + 4, PY - F.y + 8, 642, { base: Vb[3], lite: Vb[5], dark: Vb[2], moss: 0.15 });
  rect(g, F.x, F.y, F.w, 1, Vb[8]);
  for (let y = F.y + 3; y < PY + 6; y += 6) rect(g, F.x + 2, y, F.w - 4, 1, Vb[2]);
};

const drawDial = (level: FirstLightLevel, g: G2) => {
  const { PY } = level.geometry;
  const Dl = level.dial;
  ring(g, Dl, PY, Dl.r + 4, Vb[2], 3);
  ring(g, Dl, PY, Dl.r + 2, Vb[5], 3);
  ring(g, Dl, PY, Dl.r, Vb[7], 2);
  ring(g, Dl, PY, Dl.r - 2, Vb[4], 2);
  for (const n of level.notches) {
    const major = n.i % 6 === 0;
    rect(g, n.x - 1, n.y - 1, major ? 3 : 2, major ? 3 : 2, Vb[3]);
  }
  rect(g, Dl.x - 6, PY - 6, 12, 6, Vb[4]);
  rect(g, Dl.x - 6, PY - 6, 12, 1, Vb[7]);
  rect(g, Dl.x - 1, PY - Dl.r * 0.55, 2, Dl.r * 0.55 - 6, Vb[6]);
  rect(g, Dl.x - 1, PY - Dl.r * 0.55, 1, Dl.r * 0.55 - 6, Vb[8]);
  digits(g, '06', Dl.x - Dl.r * 0.5 - 4, PY - Dl.r * 0.86 - 10, 1, Vb[6]);
  digits(g, '12', Dl.x - 4, PY - Dl.r - 12, 1, Vb[6]);
  digits(g, '18', Dl.x + Dl.r * 0.5 - 4, PY - Dl.r * 0.86 - 10, 1, Vb[6]);
};

export const firstLight = (story: Pick<StoryLevel, 'id' | 'name'> & { hours?: Hours }): FirstLightLevel => {
  const hours = story.hours ?? { from: 6, to: 12 };
  const lightsOn = (i: number) => i >= hours.from && i <= hours.to;
  const readBy = Math.min(24, hours.to + 0.5);
  const level: FirstLightLevel = {
    id: story.id,
    kitId: 6,
    name: story.name,
    moteN: 0.8,
    captionBand: true,
    ambient: FIRST_LIGHT_SOUNDS.ambient,
    hours,
    geometry: empty,
    dial: { x: 0, r: 0, sweep: 0 },
    notches: [],
    breaks: [],
    pillar: { x: 0, w: 0, h: 0 },
    fallen: { x: 0, w: 0, y: 0 },
    posts: [],
    counted: 0,
    backdrop: null,
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    layout(H) {
      const LW = Math.round(RW * 1.95);
      const HOR = Math.round(H * 0.5);
      const PY = HOR + Math.round(H * 0.12);
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const dial = { x: Math.round(LW * 0.52), r: Math.round(H * 0.24), sweep: 0 };
      const breaks = [
        { x: Math.round(LW * 0.25), w: 44 },
        { x: Math.round(LW * 0.78), w: 40 },
      ];
      const plats: Plat[] = [];
      let x = 36;
      for (const b of breaks) {
        plats.push({ x, w: b.x - x, y: PY, g: true });
        x = b.x + b.w;
      }
      plats.push({ x, w: LW - 60 - x, y: PY, g: true });
      const last = plats[plats.length - 1] as Plat;
      const fallen = { x: (breaks[0]?.x ?? 0) + 14, w: 16, y: PY - 9 };
      plats.push({ ...fallen, noRespawn: true });
      const pillar = { x: Math.round(LW * 0.38), w: 22, h: 38 };
      plats.push({ x: pillar.x, w: pillar.w, y: PY - pillar.h, solid: true });
      const notches: Notch[] = [];
      for (let i = 0; i <= 24; i++) {
        const a = Math.PI - (i / 24) * Math.PI;
        notches.push({ i, x: dial.x + Math.cos(a) * dial.r, y: PY - Math.sin(a) * dial.r, lit: 0, used: lightsOn(i) });
      }
      const posts: number[] = [];
      for (let px = 70; px < LW - 100; px += 74) posts.push(px);
      Object.assign(level, { dial, breaks, fallen, pillar, notches, posts, counted: 0, backdrop: null });
      level.geometry = {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: last.x + 6, x1: pad.x, y: PY },
        plats,
        collectible: null,
        emit: [
          { x: LW * 0.5, y: PY - H * 0.15, r: LW * 0.5, rate: 1, c: DAWN.b },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: DAWN.b },
        ],
      };
    },
    build(canvasOf, { W, H }) {
      const { LW, PY, pad } = level.geometry;
      level.backdrop = buildBackdrop(level, canvasOf, W, H);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      drawTerrace(level, g, H);
      drawDial(level, g);
      canopy(g, 0, Math.round(LW * 0.22), H * 0.14, 650, DAWN_V, TRK_D);
      canopy(g, Math.round(LW * 0.8), LW, H * 0.12, 651, DAWN_V, TRK_D);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, horizon: level.backdrop.sky.horizon, wash: level.backdrop.sky.wash };
      washAll(built);
      return built;
    },
    step(dt, play) {
      const Dl = level.dial;
      const p = clamp((play.runner.x - (Dl.x - Dl.r - 20)) / (Dl.r * 2 + 40));
      const was = Math.floor(Dl.sweep);
      Dl.sweep = Math.max(Dl.sweep, p * 24);
      const hour = Math.min(23, Math.floor(Dl.sweep));
      if (hour > was && lightsOn(hour)) sound(play, FIRST_LIGHT_SOUNDS.hour, hourPitch(hour - hours.from));
      else if (hour > was) sound(play, FIRST_LIGHT_SOUNDS.tick);
      for (const n of level.notches) if (n.i <= Dl.sweep) n.lit = Math.min(1, n.lit + dt * 2);
      level.counted = Math.floor(Dl.sweep);
      if (!level.done && Dl.sweep >= readBy) {
        level.done = true;
        glitch(play, 2);
        toast(play, `${PARTS[Math.floor((hours.from + 1) / 6) * 6] ?? 'Morning'} read`);
        sound(play, FIRST_LIGHT_SOUNDS.read);
      }
      const fell = level.fall;
      waterFall(play, dt, level.geometry.PY + level.geometry.LH * 0.12);
      if (!fell && level.fall) sound(play, SPLASH);
    },
    back(frame) {
      const { X, W, H, T, cx } = frame;
      const { HOR, PY } = level.geometry;
      const backdrop = level.backdrop;
      if (!backdrop) return;
      X.drawImage(backdrop.sky.sky, 0, 0);
      drawShimmer(frame, backdrop.sky.shm, cx, 0);
      stars(frame, backdrop.sky.stars, 0);
      drawFar(frame, backdrop.far, cx, HOR, PY, backdrop.sky.horizon);
      X.drawImage(backdrop.cloud, 0, PY + 8);
      for (let i = 0; i < 8; i++) {
        const y = PY + 12 + i * Math.round((H - PY - 20) / 8);
        const x = Math.round(((((i * 131.7 + T * (6 + i * 2) - cx * 0.6) % (W + 80)) + W + 80) % (W + 80)) - 40);
        X.fillStyle = rgba(mixc(DAWN.a, Vb[6], 0.4), 0.2);
        X.fillRect(x, y, 30 + i * 6, 1);
      }
    },
    live(g: G2, frame: Frame<Play>) {
      const { PY } = level.geometry;
      const Dl = level.dial;
      const ch = frame.play.runner;
      for (const n of level.notches) {
        const t = eo(n.lit);
        if (t <= 0) continue;
        const c = n.used ? B.r300 : mixc(Vb[6], B.v500, 0.4);
        rect(g, n.x - 1, n.y - 1, 3, 3, mixc(Vb[3], c, t));
        if (n.used) {
          rect(g, n.x, n.y, 1, 1, mixc(Vb[3], B.r200, t));
          rect(g, n.x - 2, n.y - 2, 5, 5, rgba(B.r300, 0.25 * t));
        }
      }
      const t = (Dl.sweep / 24) * Math.PI;
      const mx = Dl.x + Math.cos(Math.PI - t) * (Dl.r + 1);
      const my = PY - Math.sin(t) * (Dl.r + 1);
      rect(g, mx - 1, my - 1, 3, 3, '#fbe6c2');
      rect(g, mx, my, 1, 1, DAWN.a);
      for (const px of level.posts) {
        const on = px < ch.x + 40 && Dl.sweep >= hours.from;
        rect(g, px + 1, PY - 21, 1, 1, on ? DAWN.a : Vb[8]);
      }
      drawSplash(g, frame, PY + 20);
    },
    glow(frame) {
      const { cx, W, play } = frame;
      const { PY, pad } = level.geometry;
      for (const n of level.notches) {
        const t = eo(n.lit);
        if (t <= 0 || !n.used) continue;
        glowAt(frame, n.x - cx, n.y, 11, B.r300, 0.45 * t);
      }
      for (const px of level.posts)
        if (px < play.runner.x + 40 && level.dial.sweep >= hours.from)
          glowAt(frame, px + 1 - cx, PY - 21, 7, DAWN.a, 0.25);
      glowAt(frame, pad.x + pad.w / 2 - cx, PY + 2, Math.round(W * 0.04), DAWN.b, 0.18);
    },
    fg({ X, W, cx }) {
      const fgc = level.backdrop?.fgc;
      if (!fgc) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(fgc, Math.round(o), 0);
      X.drawImage(fgc, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, cx, play } = frame;
      const { HOR, PY, LW, pad } = level.geometry;
      const p = clamp(play.runner.x / (LW - 100));
      const lift = 1 - p * 0.85;
      mist(frame, cx, PY - 6, 12, '#9a86b8', 0.3 * lift, 3, 91, 0.6);
      mist(frame, cx, PY - 22, 10, '#7a6a9a', 0.22 * lift, 2, 92, 0.8);
      mist(frame, cx, PY + H * 0.1, H * 0.08, '#c0a0b0', 0.26, 4, 93, 0.5);
      mist(frame, cx, PY + H * 0.22, H * 0.1, '#8a6a90', 0.24, 3, 94, 0.7);
      shade(frame, 0, HOR - H * 0.1, W, H * 0.16, '#c08a80', 0.14 + 0.1 * p, 'down');
      X.globalCompositeOperation = 'lighter';
      soft(frame, W * 0.5, HOR, W * 0.5, DAWN.a, 0.05 + 0.08 * p);
      soft(frame, pad.x + pad.w / 2 - cx, PY, W * 0.06, DAWN.b, 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
