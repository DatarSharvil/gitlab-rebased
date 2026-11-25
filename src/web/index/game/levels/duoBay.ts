// Ported from kit 2026-11-08: level 5, Duo bay (game.js 757-785).
import { rng } from '~/shared/seededRandom';
import type { StoryContext, StoryLevel } from '../../storyLevels';
import { glowAt, mist, puff, soft } from '../atmosphere';
import { DUO_BAY_SOUNDS, letterPitch } from '../duoBaySound';
import { glitch, type Level, type Play, sound, toast } from '../engine';
import { contextOf, ditherV } from '../kitDither';
import { COLD, clamp, eo, FAM, HC, mixc, rgba, STONE, Vb } from '../kitPalette';
import type { Frame, LevelGeometry } from '../level';
import { hazard, padDraw, type Screen, slab, termFill, terminal } from '../materials';
import { type G2, rect } from '../paint';
import { charBits, duoDraw } from '../pixelType';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';

interface Construct {
  x: number;
  seed: number;
  w: number;
  h: number;
  on: boolean;
  lit: number;
  top: number;
}

interface Tape {
  x0: number;
  x1: number;
  y: number;
  h: number;
}

export interface DuoBayLevel extends Level {
  tape: string;
  rail: Tape;
  cons: Construct[];
  term: Screen;
  ceil: number;
  punched: number;
  counted: number;
}

const LILAC = '#a997e1';
const PALE = '#e1daf7';
const BAY_V = { o: '#0a0a1e', d: '#161a3a', m: '#242a58', l: '#3a3a78', t: '#5b46b8' };

const tapeOf = (username: string, letters: number) =>
  `REVIEWED BY MACHINE CLEARED BY ${username.replace(/^@/, '')}`
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .padEnd(letters, ' ')
    .slice(0, letters);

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

export const duoBay = (
  story: Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy'>,
  context: Pick<StoryContext, 'reader'>,
): DuoBayLevel => {
  const letters = story.objects?.letters ?? { per: 1, count: story.copy.counter?.total ?? 1 };
  const reviewed = story.copy.counter?.total ?? letters.count * letters.per;
  const level: DuoBayLevel = {
    id: story.id,
    kitId: 5,
    name: story.name,
    moteN: 0.8,
    ambient: DUO_BAY_SOUNDS.ambient,
    geometry: empty,
    tape: tapeOf(context.reader.username, letters.count),
    rail: { x0: 0, x1: 0, y: 0, h: 0 },
    cons: [],
    term: { x: 0, y: 0, w: 0, h: 0 },
    ceil: 0,
    punched: 0,
    counted: 0,
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    layout(H) {
      const LW = Math.round(RW * 1.75);
      const PY = Math.round(H * 0.72);
      level.ceil = Math.round(H * 0.16);
      const pad = { x: LW - 60 - 42, w: 30, y: PY };
      level.cons = [0, 1, 2, 3, 4].map((i) => {
        const seed = 30 + i;
        return {
          x: Math.round(LW * (0.18 + i * 0.14)),
          seed,
          w: 22,
          h: 26 + (seed % 3) * 8,
          on: false,
          lit: 0,
          top: 0,
        };
      });
      const a = level.cons[2] as Construct;
      level.rail = { x0: Math.round(LW * 0.1), x1: Math.round(LW * 0.9), y: Math.round(H * 0.47), h: 12 };
      level.term = { x: Math.round(LW * 0.9) + 8, y: PY - 90, w: 48, h: 36 };
      level.punched = 0;
      level.counted = 0;
      level.geometry = {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: (level.cons[4] as Construct).x + 30, x1: pad.x, y: PY },
        plats: [{ x: 30, w: LW - 90, y: PY, g: true }, ...level.cons.map((c) => ({ x: c.x - 11, w: 22, y: PY - c.h }))],
        collectible: { x: a.x, y: PY - a.h - 13, ledgeY: PY - a.h, seed: 0, got: false, seen: 0, i: 0 },
        emit: [
          { x: LW * 0.5, y: H * 0.2, r: LW * 0.5, rate: 1.2, c: LILAC },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
        ],
      };
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad } = level.geometry;
      const { ceil, rail: Tp, term } = level;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 51, BAY_V, ceil, false);
      const roof = Math.round(LW * 0.1);
      const roofW = Math.round(LW * 0.8);
      rect(g, roof, 0, roofW, ceil - 6, '#0d0e2c');
      const sky = FAM[level.kitId]?.sky;
      if (sky) g.drawImage(ditherV(canvasOf, roofW, ceil - 6, sky, 6, 2), roof, 0);
      const rs = rng(53);
      for (let i = 0; i < 60; i++)
        rect(g, roof + Math.floor(rs() * LW * 0.8), Math.floor(rs() * (ceil - 8)), 1, 1, Vb[10]);
      for (const c of level.cons) {
        const r = rng(c.seed);
        slab(g, c.x - 11, PY - c.h, 22, c.h, 3, 0, COLD, STONE);
        rect(g, c.x - 10, PY - c.h + 3, 20, c.h - 3, Vb[4]);
        rect(g, c.x - 10, PY - c.h + 3, 1, c.h - 3, Vb[6]);
        hazard(g, c.x - 11, PY - 3, 22, 3, Vb[4], Vb[1]);
        let y = PY - c.h - 2;
        let w = 6;
        for (let k = 0; k < 4; k++) {
          const bh = 4 + Math.floor(r() * 4);
          w = Math.max(3, w + (r() < 0.5 ? -1 : 1));
          rect(g, c.x - w / 2, y - bh, w, bh, k % 2 ? Vb[2] : Vb[1]);
          rect(g, c.x - w / 2, y - bh, 1, bh, Vb[4]);
          y -= bh + 1;
        }
        c.top = y;
        rect(g, c.x - 1, y - 3, 3, 3, Vb[1]);
      }
      const span = Tp.x1 - Tp.x0;
      rect(g, Tp.x0 - 10, Tp.y - 6, span + 20, Tp.h + 16, Vb[1]);
      rect(g, Tp.x0 - 10, Tp.y - 6, span + 20, 1, Vb[3]);
      rect(g, Tp.x0 - 8, Tp.y - 2, span + 16, Tp.h + 8, '#07081e');
      for (let x = Tp.x0 - 10; x < Tp.x1 + 10; x += 60) {
        rect(g, x, Tp.y + Tp.h + 10, 3, PY - Tp.y - Tp.h - 10, Vb[2]);
        rect(g, x, Tp.y + Tp.h + 10, 1, PY - Tp.y - Tp.h - 10, Vb[3]);
      }
      terminal(g, term.x, term.y, term.w, term.h, 55);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play) {
      const ch = play.runner;
      const { x0, x1 } = level.rail;
      const want = clamp((ch.x - x0) / (x1 - x0)) * letters.count;
      if (want > level.punched) {
        level.punched = Math.min(letters.count, Math.floor(want) + 1);
        const letter = level.tape[level.punched - 1] ?? ' ';
        if (letter !== ' ') sound(play, DUO_BAY_SOUNDS.letter, letterPitch(charBits(letter)));
      }
      for (const c of level.cons) {
        if (!c.on && Math.abs(ch.x - c.x) < 30) {
          c.on = true;
          sound(play, DUO_BAY_SOUNDS.construct);
        }
        if (c.on) c.lit = Math.min(1, c.lit + dt * 2);
      }
      if (!level.done) {
        level.counted = Math.min(reviewed, level.punched * letters.per);
        if (level.punched >= letters.count) {
          level.done = true;
          glitch(play, 2);
          toast(play, 'Chorus read');
          sound(play, DUO_BAY_SOUNDS.chorus);
        }
      }
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, { T }: Frame<Play>) {
      const Tp = level.rail;
      const n = level.punched;
      const h = Tp.h;
      let cx = Tp.x0;
      for (let i = 0; i < n; i++) {
        const letter = level.tape[i] ?? ' ';
        duoDraw(g, letter, cx + 2, Tp.y, h, i === n - 1 && Math.floor(T * 6) % 2 ? Vb[11] : LILAC);
        const bits = charBits(letter);
        for (let k = 0; k < 5; k++)
          rect(g, cx + 3 + k * 3, Tp.y + h + 2 + (k < 2 ? 0 : 2), 2, 2, bits[k] === '1' ? PALE : Vb[2]);
        cx += (Tp.x1 - Tp.x0) / letters.count;
      }
      for (const c of level.cons) {
        const t = eo(c.lit);
        if (t <= 0) continue;
        rect(g, c.x - 1, c.top - 3, 3, 3, mixc(Vb[1], HC(c.seed, T), t));
        const r = rng(Math.floor(T * 8) + c.seed);
        for (let k = 0; k < 3; k++)
          rect(g, c.x - 5 + Math.floor(r() * 10), c.top - 6 - Math.floor(r() * 10), 1, 1, rgba(HC(k * 5, T), t * 0.8));
      }
      termFill(g, level.term, n, letters.count, LILAC, T);
    },
    glow(frame) {
      const { cx, W, T } = frame;
      const { PY, pad } = level.geometry;
      for (const c of level.cons) {
        const t = eo(c.lit);
        if (t > 0) glowAt(frame, c.x - cx, c.top - 2, Math.round(W * 0.04), HC(c.seed, T), 0.3 * t);
      }
      glowAt(frame, level.term.x + 24 - cx, level.term.y + 18, Math.round(W * 0.05), LILAC, 0.2);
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
      const { ceil } = level;
      for (let i = 0; i < 6; i++) {
        const wrap = W + 120;
        const x = ((((i * 131 + T * (8 + i * 3) - cx * 0.3) % wrap) + wrap) % wrap) - 60;
        puff(frame, x, ceil * 0.5 + Math.sin(T * 0.4 + i) * 6, 50, 6, HC(i * 9, T * 0.4), 0.14);
      }
      mist(frame, cx, PY - H * 0.3, H * 0.12, '#2a2448', 0.1, 1.5, 121, 0.3);
      X.globalCompositeOperation = 'lighter';
      soft(frame, W * 0.5, ceil * 0.5, W * 0.4, '#7862c8', 0.06);
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
