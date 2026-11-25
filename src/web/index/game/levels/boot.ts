// Ported from kit 2026-11-08: level 1, Boot (game.js 713-755).
import { rng } from '~/shared/seededRandom';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, soft } from '../atmosphere';
import { BOOT_SOUNDS } from '../bootSound';
import { glitch, type Level, type Play, sound, toast } from '../engine';
import { bush } from '../foliage';
import { bay, contextOf } from '../kitDither';
import { AMB, B, COLD, GROUND, mixc, NIGHT_V, rgba, Vb } from '../kitPalette';
import type { Frame, LevelGeometry, Tip } from '../level';
import { SPLASH } from '../levelSound';
import { hazard, PLATE, padDraw, plating, slab, termFill, terminal } from '../materials';
import { type G2, rect } from '../paint';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';
import { drawSplash, waterFall } from '../water';

interface Block {
  x: number;
  w: number;
  h: number;
}

export interface BootStations {
  pod: { x: number };
  outcrop: Block;
  shelf: Block;
  pit: { x: number; w: number };
  ledge: Block;
  term: { x: number; y: number; w: number; h: number };
  lift: { x: number; w: number };
  ceil: number;
}

export interface BootLevel extends Level {
  stations: BootStations;
  booted: boolean;
  boot: number;
  djDone: boolean;
  glideDone: boolean;
}

const tipsOf = (level: BootLevel, PY: number, spawnX: number, pad: { x: number }): Tip<Play>[] => {
  const { outcrop: st, shelf: sh, pit: pt, ledge: ld, term } = level.stations;
  let landedPastOutcrop = false;
  return [
    { id: 'run', x: spawnX + 40, y: PY - 50, key: '→', touchKey: 'Hold ▶', text: 'Run', done: (play) => play.moved },
    {
      id: 'jump',
      x: st.x - 40,
      y: PY - 60,
      key: 'Space',
      touchKey: 'Tap ▲',
      text: 'Jump',
      done: (play) => play.jumped,
    },
    {
      id: 'dj',
      x: sh.x - 40,
      y: PY - 90,
      key: 'Space ×2',
      touchKey: 'Tap ▲ twice',
      text: 'Too high for one jump. Jump again in the air',
      done: () => level.djDone,
      ready: (play) => (landedPastOutcrop ||= play.runner.air === 0 && play.runner.x > st.x + st.w),
    },
    {
      id: 'glide',
      x: pt.x - 36,
      y: PY - 80,
      key: 'Hold Space',
      touchKey: 'Hold ▲',
      text: 'Too wide for two. Jump twice, then hold to glide across',
      done: () => level.glideDone,
    },
    {
      id: 'collectible',
      x: ld.x + 13,
      y: PY - ld.h - 50,
      key: '',
      touchKey: '',
      text: 'An artifact. Collect it, your light grows',
      done: () => level.geometry.collectible?.got ?? true,
    },
    {
      id: 'boot',
      x: term.x + 29,
      y: term.y - 30,
      key: '',
      touchKey: '',
      text: 'The terminal boots when you reach it',
      done: () => level.booted,
    },
    {
      id: 'pad',
      x: pad.x + 15,
      y: PY - 70,
      key: '',
      touchKey: '',
      text: 'Stand on the pad to beam out',
      done: () => false,
    },
  ];
};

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

export const boot = (story: Pick<StoryLevel, 'id' | 'name'>): BootLevel => {
  const level: BootLevel = {
    id: story.id,
    kitId: 1,
    name: story.name,
    moteN: 0.25,
    ambient: BOOT_SOUNDS.ambient,
    geometry: empty,
    stations: {
      pod: { x: 0 },
      outcrop: { x: 0, w: 0, h: 0 },
      shelf: { x: 0, w: 0, h: 0 },
      pit: { x: 0, w: 0 },
      ledge: { x: 0, w: 0, h: 0 },
      term: { x: 0, y: 0, w: 0, h: 0 },
      lift: { x: 0, w: 0 },
      ceil: 0,
    },
    booted: false,
    boot: 0,
    djDone: false,
    glideDone: false,
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    layout(H) {
      const LW = Math.round(RW * 2.6);
      const PY = Math.round(H * 0.7);
      const pad = { x: LW - 60 - 42, w: 30, y: PY };
      const st = { x: Math.round(LW * 0.2), w: 34, h: 20 };
      const sh = { x: Math.round(LW * 0.34), w: 60, h: 54 };
      const pt = { x: Math.round(LW * 0.5), w: 176 };
      const ld = { x: Math.round(LW * 0.7), w: 26, h: 26 };
      const term = { x: Math.round(LW * 0.8), y: PY - 96, w: 58, h: 40 };
      level.stations = {
        pod: { x: 56 },
        outcrop: st,
        shelf: sh,
        pit: pt,
        ledge: ld,
        term,
        lift: { x: pad.x - 6, w: pad.w + 12 },
        ceil: Math.round(H * 0.14),
      };
      const spawn = { x: 112, y: PY };
      level.booted = false;
      level.boot = 0;
      level.djDone = false;
      level.glideDone = false;
      level.geometry = {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn,
        pad,
        padRun: { x0: term.x, x1: pad.x, y: PY },
        plats: [
          { x: 30, w: st.x - 30, y: PY, g: true },
          { x: st.x, w: st.w, y: PY - st.h, solid: true },
          { x: st.x + st.w, w: sh.x - (st.x + st.w), y: PY, g: true },
          { x: sh.x, w: sh.w, y: PY - sh.h, solid: true },
          { x: sh.x + sh.w, w: pt.x - (sh.x + sh.w), y: PY, g: true },
          { x: pt.x + pt.w, w: LW - 60 - (pt.x + pt.w), y: PY, g: true },
          { x: ld.x, w: ld.w, y: PY - ld.h },
        ],
        collectible: { x: ld.x + 13, y: PY - ld.h - 13, ledgeY: PY - ld.h, seed: 0, got: false, seen: 0, i: 0 },
        emit: [
          { x: LW * 0.14, y: PY - 40, r: 30, rate: 0.5, c: '#9dc8f2' },
          { x: pt.x + pt.w / 2, y: PY + 10, r: pt.w / 2, rate: 1.2, c: B.b300 },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
        ],
      };
      level.geometry.tips = tipsOf(level, PY, spawn.x, pad) as Tip[];
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad } = level.geometry;
      const { pod, outcrop: st, shelf: sh, pit: pt, ledge: ld, term: t, lift: E, ceil } = level.stations;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 11, NIGHT_V, ceil, false);
      const px = pod.x - 30;
      const pw = 76;
      const ph = 104;
      rect(g, px - 6, PY - ph - 10, pw + 12, 8, Vb[3]);
      rect(g, px - 6, PY - ph - 10, pw + 12, 1, Vb[5]);
      for (let x = px; x < px + pw; x += 18) {
        rect(g, x + 6, 0, 3, PY - ph - 10, Vb[1]);
        rect(g, x + 7, 0, 1, PY - ph - 10, Vb[2]);
      }
      rect(g, px, PY - ph, pw, ph, Vb[2]);
      rect(g, px + 2, PY - ph + 2, pw - 4, ph - 4, '#07091e');
      rect(g, px + 2, PY - ph + 2, pw - 4, 1, Vb[4]);
      rect(g, px + 2, PY - ph + 2, 1, ph - 4, Vb[3]);
      for (let y = PY - ph + 8; y < PY - 8; y += 5) rect(g, px + 6, y, pw - 12, 1, mixc('#07091e', B.b600, 0.22));
      rect(g, px + pw - 2, PY - ph - 6, 14, ph * 0.7, Vb[3]);
      rect(g, px + pw, PY - ph - 4, 10, ph * 0.7 - 4, Vb[2]);
      rect(g, px + pw + 1, PY - ph, 8, ph * 0.7 - 8, '#0b1a3a');
      for (let k = 0; k < ph - 20; k += 3)
        rect(g, px + pw * 0.42 + Math.round(Math.sin(k * 0.3) * 3), PY - ph + 10 + k, 1, 2, Vb[6]);
      rect(g, px + 6, PY - 16, pw - 12, 10, mixc('#07091e', B.b600, 0.45));
      rect(g, px + 6, PY - 16, pw - 12, 1, B.b300);
      rect(g, px - 8, PY - 6, pw + 16, 6, Vb[3]);
      hazard(g, px - 8, PY - 8, pw + 16, 2, Vb[4], Vb[1]);
      rect(g, px - 4, PY - ph - 18, 20, 8, Vb[2]);
      rect(g, px - 2, PY - ph - 16, 16, 4, '#07081e');
      rect(g, px, PY - ph - 15, 2, 2, B.b300);
      for (let i = 0; i < 2; i++) {
        const tx = Math.round(LW * (0.12 + i * 0.05));
        const tw = 22;
        const th = 70;
        rect(g, tx - 2, PY - th - 6, tw + 4, 6, Vb[3]);
        rect(g, tx, PY - th, tw, th, '#0b1a3a');
        rect(g, tx, PY - th, 1, th, Vb[5]);
        rect(g, tx + tw - 1, PY - th, 1, th, Vb[4]);
        const r = rng(60 + i);
        for (let y = PY - th + 4; y < PY - 4; y += 3)
          if (r() < 0.5) rect(g, tx + 2 + Math.floor(r() * (tw - 4)), y, 1, 1, B.b600);
        bush(
          g,
          tx + 3,
          PY - 6,
          tw - 6,
          16,
          70 + i,
          { o: '#0a1a2e', d: '#12304a', m: '#1a4a5e', l: '#2a6a70', t: B.b300 },
          0.6,
        );
        rect(g, tx - 2, PY - 6, tw + 4, 6, Vb[3]);
        hazard(g, tx - 2, PY - 8, tw + 4, 2, Vb[4], Vb[1]);
      }
      plating(g, st.x, PY - st.h, st.w, st.h, 80, PLATE);
      rect(g, st.x, PY - st.h, st.w, 1, Vb[8]);
      hazard(g, st.x, PY - st.h + 2, st.w, 2, Vb[4], Vb[1]);
      plating(g, sh.x, PY - sh.h, sh.w, sh.h, 82, PLATE);
      rect(g, sh.x, PY - sh.h, sh.w, 1, Vb[8]);
      hazard(g, sh.x, PY - sh.h + 2, sh.w, 2, Vb[4], Vb[1]);
      for (let k = 0; k < 3; k++) rect(g, sh.x + 8 + k * 18, PY - sh.h + 10, 10, 6, Vb[0]);
      g.clearRect(pt.x, PY, pt.w, H - PY);
      rect(g, pt.x, PY + 12, pt.w, H - PY - 12, '#0b1a3a');
      rect(g, pt.x - 2, PY, 2, H - PY, Vb[3]);
      rect(g, pt.x + pt.w, PY, 2, H - PY, Vb[3]);
      hazard(g, pt.x - 8, PY, 8, 3, B.gold, Vb[1]);
      hazard(g, pt.x + pt.w, PY, 8, 3, B.gold, Vb[1]);
      for (let x = pt.x + 6; x < pt.x + pt.w - 6; x += 14) rect(g, x, PY + 30, 4, H - PY - 30, Vb[1]);
      rect(g, ld.x + ld.w / 2 - 2, PY - ld.h + 6, 4, ld.h - 6, Vb[3]);
      rect(g, ld.x + ld.w / 2 - 2, PY - ld.h + 6, 1, ld.h - 6, Vb[5]);
      slab(g, ld.x, PY - ld.h, ld.w, 6, 2, 0, COLD, GROUND);
      rect(g, ld.x, PY - ld.h, ld.w, 1, Vb[9]);
      terminal(g, t.x, t.y, t.w, t.h, 81);
      rect(g, E.x - 6, 0, E.w + 12, PY, Vb[1]);
      rect(g, E.x - 6, 0, 1, PY, Vb[3]);
      rect(g, E.x + E.w + 5, 0, 1, PY, Vb[3]);
      for (let y = 6; y < PY - 50; y += 10) rect(g, E.x - 4, y, E.w + 8, 1, Vb[2]);
      rect(g, E.x - 2, PY - 54, E.w + 4, 4, Vb[3]);
      for (let x = E.x; x < E.x + E.w; x += 5) rect(g, x, PY - 50, 1, 50, Vb[3]);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play) {
      const ch = play.runner;
      const { shelf, pit, term } = level.stations;
      if (!level.djDone && ch.jumps >= 2 && ch.air && ch.x > shelf.x - 120) level.djDone = true;
      if (!level.glideDone && ch.glide && ch.x > pit.x - 80) level.glideDone = true;
      if (!level.booted && ch.x > term.x - 20) {
        level.booted = true;
        glitch(play, 2);
        toast(play, 'Runner online');
        sound(play, BOOT_SOUNDS.terminal);
        level.done = true;
      }
      if (level.booted) level.boot = Math.min(1, level.boot + dt * 0.6);
      const fell = level.fall;
      waterFall(play, dt, level.geometry.PY + 10);
      if (!fell && level.fall) sound(play, SPLASH);
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, frame: Frame<Play>) {
      const { T } = frame;
      const { PY, LW } = level.geometry;
      const { term: t, lift: E, pit: pt } = level.stations;
      termFill(g, t, level.boot * 365, 365, B.b300, T);
      const scan = t.y + 2 + Math.floor((T * 22) % (t.h - 4));
      g.fillStyle = rgba(COLD.b, 0.12);
      g.fillRect(t.x + 1, scan, t.w - 2, 1);
      const flicker = 0.5 + 0.3 * Math.sin(T * 1.3);
      g.fillStyle = rgba(AMB.b, flicker * 0.9);
      for (let x = E.x; x < E.x + E.w; x += 2) if (bay(x, Math.floor(T * 4)) < 0.5) g.fillRect(x, 0, 1, PY - 54);
      const fw = Math.floor(T * 20);
      for (let x = pt.x; x < pt.x + pt.w; x += 2)
        if ((x / 2 + fw) % 9 === 0) rect(g, x, PY + 13 + Math.round(Math.sin(x * 0.2 + T * 3) * 2), 2, 1, B.b300);
      rect(g, pt.x, PY + 12, pt.w, 1, rgba(B.b300, 0.5));
      for (let i = 0; i < 2; i++) {
        const tx = Math.round(LW * (0.1 + i * 0.05));
        const r = rng(Math.floor(T * 2) + i);
        for (let k = 0; k < 4; k++)
          rect(g, tx + 3 + Math.floor(r() * 16), PY - 66 + Math.floor(r() * 56), 1, 1, '#9dc8f2');
      }
      drawSplash(g, frame, PY + 12);
    },
    glow(frame) {
      const { cx, W } = frame;
      const { PY, LW } = level.geometry;
      const { pod, term: t, lift: E, pit } = level.stations;
      glowAt(frame, pod.x + 8 - cx, PY - 12, Math.round(W * 0.07), B.b300, 0.3);
      glowAt(frame, pod.x + 8 - cx, PY - 60, Math.round(W * 0.05), B.b300, 0.12);
      for (let i = 0; i < 2; i++)
        glowAt(frame, Math.round(LW * (0.1 + i * 0.05)) + 11 - cx, PY - 36, Math.round(W * 0.05), B.b300, 0.2);
      glowAt(frame, t.x + t.w / 2 - cx, t.y + t.h / 2, Math.round(W * 0.05), B.b300, level.booted ? 0.28 : 0.12);
      glowAt(frame, E.x + E.w / 2 - cx, PY - 40, Math.round(W * 0.08), AMB.a, 0.22);
      glowAt(frame, pit.x + pit.w / 2 - cx, PY + 16, Math.round(W * 0.12), B.b300, 0.14);
    },
    fg({ X, W, H, cx }) {
      X.fillStyle = Vb[0];
      X.fillRect(0, 0, W, Math.round(H * 0.045));
      const px = Math.round(-cx * 1.3) - 20;
      X.fillRect(px, 0, 30, H);
      X.fillRect(px + Math.round(level.geometry.LW * 1.3) + 10, 0, 30, H);
    },
    atm(frame) {
      const { X, W, H, cx } = frame;
      const { PY, LW, pad } = level.geometry;
      const { lift: E, pit } = level.stations;
      mist(frame, cx, PY - H * 0.3, H * 0.12, '#1a2448', 0.12, 1.5, 111, 0.3);
      X.globalCompositeOperation = 'lighter';
      soft(frame, E.x + E.w / 2 - cx, PY - 40, W * 0.1, AMB.a, 0.1);
      for (let i = 0; i < 2; i++)
        soft(frame, Math.round(LW * (0.1 + i * 0.05)) + 11 - cx, PY - 36, W * 0.07, B.b300, 0.08);
      soft(frame, pit.x + pit.w / 2 - cx, PY + 14, W * 0.16, B.b300, 0.08);
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
