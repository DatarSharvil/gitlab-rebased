// Ported from kit 2026-11-08: level 12, The canal (game.js 869-910), branch spouts dropped.
import { rng } from '~/shared/seededRandom';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, rays, soft } from '../atmosphere';
import { glitch, type Level, type Play, toast } from '../engine';
import { contextOf, ditherV } from '../kitDither';
import { B, COLD, clamp, HC, lerp, mixc, NIGHT_V, rgba, STONE, Vb } from '../kitPalette';
import type { Frame, LevelGeometry } from '../level';
import { concrete, hazard, padDraw, slab } from '../materials';
import { type G2, rect } from '../paint';
import { digits, digitsWidth } from '../pixelType';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';
import { drawSplash, waterFall } from '../water';

interface Gap {
  x: number;
  w: number;
}

export interface CanalLevel extends Level {
  c0: number;
  c1: number;
  ceil: number;
  ledge: { x: number; w: number; h: number };
  gaps: Gap[];
  fill: number;
  flood: number;
  counted: number;
  wcol: HTMLCanvasElement[];
  surface: (x: number) => number;
}

const MONTHS = 12;
const SEGMENTS = 6;
const BREAK = 34;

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

export const canal = (story: Pick<StoryLevel, 'id' | 'name' | 'place'>): CanalLevel => {
  const depths = story.place?.canal?.depths ?? Array.from({ length: MONTHS }, () => 0);
  const depthOf = (month: number) => depths[clamp(month, 0, MONTHS - 1)] ?? 0;
  const load = (x: number) => {
    const q = clamp((x - level.c0) / (level.c1 - level.c0)) * MONTHS - 0.5;
    const m = clamp(Math.floor(q), 0, MONTHS - 1);
    const f = q - m;
    const s = f < 0.35 ? 0 : f > 0.65 ? 1 : (f - 0.35) / 0.3;
    return lerp(depthOf(m), depthOf(m + 1), s);
  };
  const gapAt = (x: number) => level.gaps.find((g) => x >= g.x && x < g.x + g.w);
  const level: CanalLevel = {
    id: story.id,
    kitId: 12,
    name: story.name,
    moteN: 0.8,
    geometry: empty,
    c0: 0,
    c1: 0,
    ceil: 0,
    ledge: { x: 0, w: 0, h: 0 },
    gaps: [],
    fill: 0,
    flood: 0,
    counted: 0,
    wcol: [],
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    surface(x) {
      const { PY } = level.geometry;
      const raw = PY + 14 - load(x) * 12 - level.flood * 4;
      const g = gapAt(x);
      if (g) return raw + 6 * (1 - Math.abs((x - g.x) / g.w - 0.5) * 2);
      return Math.max(raw, PY + 3);
    },
    layout(H) {
      const LW = Math.round(RW * 2.6);
      const PY = Math.round(H * 0.66);
      level.ceil = Math.round(H * 0.1);
      const pad = { x: LW - 60 - 42, w: 30, y: PY };
      const x0 = 100;
      const x1 = LW - 140;
      level.c0 = x0;
      level.c1 = x1;
      const plats = [{ x: 30, w: x0 - 30, y: PY, g: true }];
      let x = x0;
      for (let i = 0; i < SEGMENTS; i++) {
        const w = Math.round((x1 - x0) / SEGMENTS) - (i < SEGMENTS - 1 ? BREAK : 0);
        plats.push({ x, w, y: PY, g: true });
        x += w + BREAK;
      }
      plats.push({ x: x1, w: LW - 60 - x1, y: PY, g: true });
      level.gaps = plats.slice(1).flatMap((b, i) => {
        const a = plats[i] as (typeof plats)[number];
        return b.x > a.x + a.w + 2 ? [{ x: a.x + a.w, w: b.x - (a.x + a.w) }] : [];
      });
      const ledge = { x: Math.round(LW * 0.45), w: 28, h: 36 };
      level.ledge = ledge;
      level.fill = 0;
      level.flood = 0;
      level.counted = 0;
      level.geometry = {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: x1, x1: pad.x, y: PY },
        plats: [...plats, { x: ledge.x, w: ledge.w, y: PY - ledge.h }],
        collectible: {
          x: ledge.x + 14,
          y: PY - ledge.h - 13,
          ledgeY: PY - ledge.h,
          seed: 0,
          got: false,
          seen: 0,
          i: 0,
        },
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad, plats } = level.geometry;
      const { c0, c1, ledge: ld } = level;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 141, NIGHT_V, level.ceil, true);
      rect(g, c0, PY + 4, c1 - c0, H - PY - 4, Vb[0]);
      rect(g, c0, PY + 4, c1 - c0, 1, Vb[2]);
      for (const p of plats) {
        if (!p.g) continue;
        slab(g, p.x, PY, p.w, 8, 3, 0.05, COLD, STONE);
        hazard(g, p.x, PY + 8, p.w, 2, Vb[4], Vb[1]);
        rect(g, p.x + 2, PY + 10, 2, H - PY - 10, Vb[2]);
        rect(g, p.x + p.w - 4, PY + 10, 2, H - PY - 10, Vb[2]);
      }
      concrete(g, ld.x, PY - ld.h, ld.w, ld.h, 150);
      rect(g, ld.x, PY - ld.h, ld.w, 1, Vb[8]);
      hazard(g, ld.x, PY - ld.h + 2, ld.w, 2, Vb[4], Vb[1]);
      rect(g, c1 - 6, PY - 60, 12, 60, Vb[0]);
      rect(g, c1 - 8, PY - 64, 16, 4, Vb[3]);
      digits(g, 'MAIN', c1 - Math.round(digitsWidth('MAIN') / 2), PY - 74, 1, Vb[6]);
      padDraw(g, pad.x, PY, pad.w);
      level.wcol = [0, 1, 2].map((k) =>
        ditherV(
          canvasOf,
          2,
          H,
          [
            [B.v500, B.v300, B.v200][k] as string,
            mixc([B.v300, B.v200, B.v200][k] as string, Vb[2], 0.45),
            Vb[2],
            Vb[1],
          ],
          8,
          1,
        ),
      );
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      level.fill = Math.max(level.fill, clamp((ch.x - level.c0) / (level.c1 - level.c0)));
      if (!level.done) {
        level.counted = Math.floor(level.fill * MONTHS);
        if (level.fill >= 0.98) {
          level.done = true;
          level.counted = MONTHS;
          glitch(play, 3);
          toast(play, 'Merged to main');
        }
      }
      level.flood = Math.min(1, level.flood + dt * (level.done ? 0.5 : 0));
      waterFall(play, dt, level.geometry.PY + 14);
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, frame: Frame<Play>) {
      const { T, H } = frame;
      const { PY } = level.geometry;
      const { c0, c1 } = level;
      const xf = c0 + (c1 - c0) * level.fill;
      const flow = Math.floor(T * 18);
      for (let x = c0; x < xf; x += 2) {
        const v = load(x);
        const ys = Math.round(level.surface(x));
        const column = level.wcol[v > 0.7 ? 2 : v > 0.3 ? 1 : 0];
        const dep = Math.round((H - ys) * (0.5 + 0.5 * v));
        if (column && dep > 0) {
          g.globalAlpha = 0.9;
          g.drawImage(column, 0, 0, 2, dep, x, ys, 2, H - ys);
          g.globalAlpha = 1;
        }
        rect(g, x, ys, 2, 1, mixc(B.v300, B.v100, v * 0.9));
        if ((x / 2 + flow) % 7 === 0) rect(g, x, ys + 1, 2, 1, HC(x / 4, T * 0.4));
        if (v > 0.6 && (x / 2 + flow) % 3 === 0) rect(g, x, ys + 4 + Math.round(v * 6), 2, 1, HC(x / 3 + 10, T * 0.4));
        if ((x / 2 + Math.floor(T * 6)) % 13 === 0)
          rect(g, x, ys + 8 + Math.floor((x * 7) % 40), 2, 1, rgba(B.bone, 0.3));
      }
      for (const gap of level.gaps) {
        if (gap.x > xf) continue;
        const ys = Math.round(level.surface(gap.x + gap.w / 2));
        const v = load(gap.x);
        for (const ex of [gap.x + 1, gap.x + gap.w - 3])
          for (let y = PY + 10; y < ys; y += 2) if ((y / 2 + flow) % 3) rect(g, ex, y, 2, 2, rgba(B.v200, 0.7));
        for (let x = gap.x + 4; x < gap.x + gap.w - 4; x += 3) {
          const ph = (flow + x) % 11;
          if (ph < 6) rect(g, x, ys + 2 + ph * 5 + Math.floor((x * 3) % 7), 1, 3, rgba(B.bone, 0.35 + 0.3 * v));
        }
        const r = rng(flow + gap.x);
        for (let k = 0; k < 6; k++)
          rect(g, gap.x + Math.floor(r() * gap.w), ys - 1 - Math.floor(r() * 3), 1, 1, rgba(B.bone, 0.8));
      }
      drawSplash(g, frame, PY + 8);
    },
    glow(frame) {
      const { cx, W } = frame;
      const { PY, pad } = level.geometry;
      const { c0, c1 } = level;
      const xf = c0 + (c1 - c0) * level.fill;
      for (let x = c0; x < xf; x += 36) {
        const v = depthOf(Math.floor(((x - c0) / (c1 - c0)) * MONTHS));
        const sx = x - cx;
        if (sx < -40 || sx > W + 40) continue;
        const r = Math.round(W * 0.03) + Math.round(v * 18);
        glowAt(frame, sx, level.surface(x) + 10, r, v > 0.7 ? B.v200 : B.v300, 0.26 + 0.3 * v + 0.2 * level.flood);
      }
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
      mist(frame, cx, PY + 20, 10, '#5b46b8', 0.14 + 0.1 * level.fill, 2, 161, 0.9);
      mist(frame, cx, PY - H * 0.25, H * 0.12, '#2a2448', 0.1, 1.5, 162, 0.3);
      X.globalCompositeOperation = 'lighter';
      soft(frame, W * 0.5, PY + 16, W * 0.5, '#7862c8', 0.05 + 0.1 * level.fill);
      if (level.done)
        rays(
          frame,
          W * 0.5,
          PY + 20,
          W * 0.7,
          B.v300,
          0.05 * level.flood,
          9,
          Math.PI * 1.5,
          -Math.PI / 2 + Math.sin(T * 0.08) * 0.08,
        );
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
