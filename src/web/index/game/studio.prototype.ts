// PROTOTYPE, not for merging: the collaboration route's approvals and designs level, built on Duo bay's frame.
import { rng } from '~/shared/seededRandom';
import type { StoryLevel } from '../storyLevels';
import { glowAt, mist, puff, soft } from './atmosphere';
import { glitch, type Level, type Play, toast } from './engine';
import { contextOf, ditherV } from './kitDither';
import { AMB, clamp, eo, FAM, HC, mixc, rgba, STONE, Vb } from './kitPalette';
import type { Frame, LevelGeometry } from './level';
import { hazard, padDraw, type Screen, slab, termFill, terminal } from './materials';
import { type G2, rect } from './paint';
import { intBack, interior, washAll } from './scenery';
import { RW } from './view';

interface Pedestal {
  x: number;
  seed: number;
  h: number;
}

interface Easel {
  x: number;
  seed: number;
  lit: number;
}

export interface StudioLevel extends Level {
  tape: string;
  rail: { x0: number; x1: number; y: number; h: number };
  pedestals: Pedestal[];
  easels: Easel[];
  term: Screen;
  ceil: number;
  punched: number;
  hung: number;
}

const INK = '#f7b951';
const PAPER = '#fada9c';
const STUDIO_V = { o: '#140a12', d: '#2a1420', m: '#45222c', l: '#6a3436', t: '#c2683a' };
const DESIGN = ['#fc7988', '#f7b951', '#84d4b6', '#a997e1', '#fada9c'];
const CHECK = ['.....#', '....#.', '#..#..', '.##...'];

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

export type StudioLeads = 'approvals' | 'designs';

export const studio =
  (leads: StudioLeads) =>
  (story: Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy'>): StudioLevel => {
    const stamps = story.objects?.stamps ?? { per: 1, count: 0 };
    const easels = story.objects?.easels ?? { per: 1, count: 0, lit: 0 };
    const total = story.copy.counter?.total ?? 0;
    const level: StudioLevel = {
      id: story.id,
      kitId: 14,
      name: story.name,
      moteN: 0.6,
      geometry: empty,
      tape: '#'.repeat(Math.max(stamps.count, 1)),
      rail: { x0: 0, x1: 0, y: 0, h: 0 },
      pedestals: [],
      easels: [],
      term: { x: 0, y: 0, w: 0, h: 0 },
      ceil: 0,
      punched: 0,
      hung: 0,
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
        level.pedestals = [0, 1, 2, 3, 4].map((i) => ({ x: Math.round(LW * (0.18 + i * 0.14)), seed: 30 + i, h: 0 }));
        for (const p of level.pedestals) p.h = 26 + (p.seed % 3) * 8;
        const gaps = [0.11, 0.25, 0.39, 0.53, 0.67, 0.81];
        level.easels = Array.from({ length: easels.count }, (_, i) => {
          const gap = gaps[Math.floor((i * gaps.length) / easels.count)] ?? 0.5;
          const shared = Math.ceil(easels.count / gaps.length);
          return { x: Math.round(LW * (gap + ((i % shared) - (shared - 1) / 2) * 0.035)), seed: 70 + i, lit: 0 };
        });
        const a = level.pedestals[2] as Pedestal;
        level.rail = { x0: Math.round(LW * 0.1), x1: Math.round(LW * 0.9), y: Math.round(H * 0.47), h: 12 };
        level.term = { x: Math.round(LW * 0.9) + 8, y: PY - 90, w: 48, h: 36 };
        level.punched = 0;
        level.hung = 0;
        level.counted = 0;
        level.geometry = {
          LW,
          LH: H,
          HOR: 0,
          PY,
          spawn: { x: 60, y: PY },
          pad,
          padRun: { x0: (level.pedestals[4] as Pedestal).x + 30, x1: pad.x, y: PY },
          plats: [
            { x: 30, w: LW - 90, y: PY, g: true },
            ...level.pedestals.map((p) => ({ x: p.x - 11, w: 22, y: PY - p.h })),
          ],
          collectible: { x: a.x, y: PY - a.h - 13, ledgeY: PY - a.h, seed: 0, got: false, seen: 0, i: 0 },
          emit: [
            { x: LW * 0.5, y: H * 0.2, r: LW * 0.5, rate: 1.2, c: INK },
            { x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] },
          ],
        };
      },
      build(canvasOf, { H }) {
        const { LW, PY, pad } = level.geometry;
        const { ceil, rail: Tp, term } = level;
        const mid = canvasOf(LW, H);
        const g = contextOf(mid);
        const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 61, STUDIO_V, ceil, false);
        const roof = Math.round(LW * 0.1);
        const roofW = Math.round(LW * 0.8);
        rect(g, roof, 0, roofW, ceil - 6, '#1c0e16');
        const sky = FAM[level.kitId]?.sky;
        if (sky) g.drawImage(ditherV(canvasOf, roofW, ceil - 6, sky, 6, 2), roof, 0);
        for (let x = roof; x < roof + roofW; x += 24) rect(g, x, 0, 2, ceil - 6, '#1c0e16');
        for (const e of level.easels) {
          for (let k = 0; k < 30; k += 2) {
            rect(g, e.x - 7 + Math.round(k / 5), PY - k, 2, 2, AMB.d);
            rect(g, e.x + 6 - Math.round(k / 5), PY - k, 2, 2, AMB.d);
          }
          rect(g, e.x, PY - 34, 1, 34, AMB.c);
          rect(g, e.x - 10, PY - 40, 21, 15, AMB.d);
          rect(g, e.x - 9, PY - 39, 19, 13, '#24121c');
          rect(g, e.x - 11, PY - 25, 23, 2, AMB.c);
        }
        for (const p of level.pedestals) {
          slab(g, p.x - 11, PY - p.h, 22, p.h, 3, 0, AMB, STONE);
          rect(g, p.x - 10, PY - p.h + 3, 20, p.h - 3, Vb[4]);
          hazard(g, p.x - 11, PY - 3, 22, 3, AMB.c, Vb[1]);
        }
        if (stamps.count > 0) {
          const span = Tp.x1 - Tp.x0;
          rect(g, Tp.x0 - 10, Tp.y - 6, span + 20, Tp.h + 16, Vb[1]);
          rect(g, Tp.x0 - 8, Tp.y - 4, span + 16, Tp.h + 12, mixc(PAPER, Vb[2], 0.82));
          for (let x = Tp.x0 - 10; x < Tp.x1 + 10; x += 60) rect(g, x, Tp.y - 10, 2, 6, Vb[3]);
        }
        terminal(g, term.x, term.y, term.w, term.h, 65);
        padDraw(g, pad.x, PY, pad.w);
        const built = { mid, ...lit };
        washAll(built);
        return built;
      },
      step(dt, play) {
        const ch = play.runner;
        const { x0, x1 } = level.rail;
        const want = clamp((ch.x - x0) / (x1 - x0)) * stamps.count;
        if (want > level.punched) level.punched = Math.min(stamps.count, Math.floor(want) + 1);
        for (const e of level.easels) {
          if (e.lit === 0 && ch.x > e.x - 12) e.lit = 0.01;
          if (e.lit > 0) e.lit = Math.min(1, e.lit + dt * 1.5);
        }
        level.hung = level.easels.filter((e) => e.lit > 0).length;
        if (level.done) return;
        level.counted =
          leads === 'approvals'
            ? Math.min(total, level.punched * stamps.per)
            : Math.min(total, level.hung * easels.per);
        const stamped = level.punched >= stamps.count;
        const hung = level.hung >= level.easels.length;
        if (stamped && hung && ch.x > x1 - 20) {
          level.done = true;
          glitch(play, 2);
          toast(play, 'Signed off');
        }
      },
      back(frame) {
        intBack(frame);
      },
      live(g: G2, { T }: Frame<Play>) {
        const Tp = level.rail;
        const n = level.punched;
        const step = (Tp.x1 - Tp.x0) / Math.max(1, stamps.count);
        for (let i = 0; i < n; i++) {
          const x = Math.round(Tp.x0 + i * step + step / 2 - 4);
          const col = i === n - 1 && Math.floor(T * 6) % 2 ? Vb[11] : INK;
          rect(g, x - 1, Tp.y, 10, 1, col);
          rect(g, x - 1, Tp.y + 9, 10, 1, col);
          rect(g, x - 1, Tp.y, 1, 10, col);
          rect(g, x + 8, Tp.y, 1, 10, col);
          CHECK.forEach((row, y) => {
            [...row].forEach((bit, cx) => {
              if (bit === '#') rect(g, x + 1 + cx, Tp.y + 3 + y, 1, 1, col);
            });
          });
        }
        for (const e of level.easels) {
          const t = eo(e.lit);
          if (t <= 0) continue;
          const r = rng(e.seed);
          for (let k = 0; k < 5; k++) {
            const w = 3 + Math.floor(r() * 8);
            const h = 2 + Math.floor(r() * 5);
            const x = e.x - 9 + Math.floor(r() * (19 - w));
            const y = level.geometry.PY - 39 + Math.floor(r() * (13 - h));
            rect(g, x, y, w, h, rgba(DESIGN[(e.seed + k) % DESIGN.length] ?? INK, t));
          }
        }
        termFill(
          g,
          level.term,
          leads === 'approvals' ? n : level.hung,
          Math.max(1, leads === 'approvals' ? stamps.count : level.easels.length),
          INK,
          T,
        );
      },
      glow(frame) {
        const { cx, W } = frame;
        const { PY, pad } = level.geometry;
        for (const e of level.easels) {
          const t = eo(e.lit);
          if (t > 0) glowAt(frame, e.x - cx, PY - 33, Math.round(W * 0.05), PAPER, 0.28 * t);
        }
        glowAt(frame, level.term.x + 24 - cx, level.term.y + 18, Math.round(W * 0.05), INK, 0.2);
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
        for (let i = 0; i < 5; i++) {
          const wrap = W + 120;
          const x = ((((i * 151 + T * (6 + i * 2) - cx * 0.3) % wrap) + wrap) % wrap) - 60;
          puff(frame, x, ceil * 0.5 + Math.sin(T * 0.4 + i) * 6, 50, 6, HC(i * 7, T * 0.4), 0.1);
        }
        mist(frame, cx, PY - H * 0.3, H * 0.12, '#48262c', 0.1, 1.5, 131, 0.3);
        X.globalCompositeOperation = 'lighter';
        soft(frame, W * 0.5, ceil * 0.5, W * 0.4, INK, 0.06);
        soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
        X.globalCompositeOperation = 'source-over';
      },
    };
    return level;
  };
