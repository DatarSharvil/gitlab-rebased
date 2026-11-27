// Ported from kit 2026-11-08: level 11, The complex (game.js 845-867).
import { rng } from '~/shared/seededRandom';
import { CHANGES } from '../../levelCopy';
import { CEILINGS } from '../../levelObjects';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, soft } from '../atmosphere';
import { COMPLEX_SOUNDS } from '../complexSound';
import { type Declared, declared, glitch, type Level, landmark, type Play, sound, toast } from '../engine';
import { contextOf } from '../kitDither';
import { AMB, eo, mixc, NIGHT_V, Vb } from '../kitPalette';
import type { Frame } from '../level';
import { bead, concrete, dlink, hazard, padDraw, type Screen, termFill, terminal } from '../materials';
import { type G2, rect } from '../paint';
import { stepPitch } from '../runnerSound';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';
import { beaconLabel } from './beacons';

export interface Tower {
  x: number;
  w: number;
  h: number;
  i: number;
  projects: number;
  people: number;
  label: string;
  href?: string;
  on: boolean;
  lit: number;
}

interface Home {
  x: number;
  w: number;
  h: number;
}

interface Step {
  x: number;
  w: number;
  h: number;
}

export interface ComplexLevel extends Level {
  home: Home;
  towers: Tower[];
  steps: Step[];
  term: Screen;
  ceil: number;
}

const SPAWN_X = 60;
const WIDEST = 28;

const shares = (others: number, n: number) =>
  Array.from({ length: n }, (_, i) => Math.round(((i + 1) * others) / n) - Math.round((i * others) / n));

/** How much of the network's hum runs before any tower is linked: the home tower alone. */
const IDLE = 0.2;
const ROOF = 12;
const READ_LIST = 5;

export const complex = (story: Pick<StoryLevel, 'id' | 'name' | 'place' | 'noun'>): Declared<ComplexLevel> => {
  const others = Math.max(0, story.place?.network?.towers ?? 0);
  const collab = story.place?.network?.people ?? 0;
  const named = story.place?.network?.named;
  const n = named?.length ?? Math.min(others, CEILINGS.pillar);
  const projects = named?.map((row) => row.projects) ?? shares(others, n);
  const labels = named?.map((row, i) => beaconLabel(row, i, story.noun ?? CHANGES)) ?? [];
  const people = Math.min(CEILINGS.window, Math.max(1, Math.round(collab / Math.max(1, n))));
  const level: ComplexLevel = declared({
    id: story.id,
    kitId: 11,
    name: story.name,
    moteN: 0.6,
    ambient: COMPLEX_SOUNDS.ambient,
    layer: COMPLEX_SOUNDS.hum,
    layerShare: IDLE,
    home: { x: 0, w: 0, h: 0 },
    towers: [],
    steps: [],
    term: { x: 0, y: 0, w: 0, h: 0 },
    ceil: 0,
    layout(H) {
      const LW = Math.round(RW * 2.3);
      const PY = Math.round(H * 0.72);
      level.ceil = Math.round(H * 0.1);
      const pad = { x: LW - 60 - 42, w: 30, y: PY };
      const home = { x: Math.round(LW * 0.48), w: 36, h: Math.round(H * 0.4) };
      const term = { x: Math.round(LW * 0.9), y: PY - 96, w: 52, h: 40 };
      const foot = home.x + 18;
      const right = Math.floor(n / 2);
      const left = Math.ceil(n / 2);
      const gap = Math.min(
        others + 1 <= 5 ? 110 : 62,
        right ? Math.floor((term.x - 20 - WIDEST - foot - 60) / right) : Infinity,
        left ? Math.floor((foot - 60 - (SPAWN_X - 20)) / left) : Infinity,
      );
      level.home = home;
      level.term = term;
      level.towers = projects.map((count, i) => {
        const side = i % 2 ? 1 : -1;
        const k = Math.floor(i / 2) + 1;
        return {
          x: foot + side * (60 + k * gap),
          w: 16 + (i % 3) * 6,
          h: 40 + ((i * 37) % 5) * 14,
          i,
          projects: count,
          people,
          label: labels[i] ?? '',
          ...(named?.[i]?.href && { href: named[i].href }),
          on: false,
          lit: 0,
        };
      });
      level.steps = [
        { x: home.x - 70, w: 30, h: 22 },
        { x: home.x - 36, w: 30, h: 44 },
      ];
      level.counted = undefined;
      return {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn: { x: SPAWN_X, y: PY },
        pad,
        padRun: { x0: term.x - 20, x1: pad.x, y: PY },
        plats: [{ x: 30, w: LW - 90, y: PY, g: true }, ...level.steps.map((s) => ({ x: s.x, w: s.w, y: PY - s.h }))],
        collectible: null,
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad } = level.geometry;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 111, NIGHT_V, level.ceil, true);
      const Hm = level.home;
      for (const t of level.towers) {
        rect(g, t.x, PY - t.h, t.w, t.h, Vb[1]);
        rect(g, t.x, PY - t.h, t.w, 1, Vb[6]);
        rect(g, t.x, PY - t.h, 1, t.h, Vb[3]);
        rect(g, t.x + t.w - 2, PY - t.h, 2, t.h, Vb[0]);
        for (let y = PY - t.h + 6; y < PY - 4; y += 6) rect(g, t.x + 2, y, t.w - 5, 1, mixc(Vb[1], Vb[2], 0.5));
        rect(g, t.x + t.w - 3, PY - t.h - 6, 3, 6, Vb[3]);
      }
      rect(g, Hm.x, PY - Hm.h, Hm.w, Hm.h, Vb[1]);
      rect(g, Hm.x, PY - Hm.h, 1, Hm.h, Vb[4]);
      rect(g, Hm.x + Hm.w - 2, PY - Hm.h, 2, Hm.h, Vb[0]);
      rect(g, Hm.x, PY - Hm.h, Hm.w, 1, Vb[8]);
      rect(g, Hm.x + Hm.w / 2 - 2, PY - Hm.h - 14, 4, 14, Vb[3]);
      rect(g, Hm.x + Hm.w / 2 - 1, PY - Hm.h - 16, 2, 2, AMB.a);
      for (let y = PY - Hm.h + 8; y < PY - 8; y += 9)
        for (let x = Hm.x + 5; x < Hm.x + Hm.w - 5; x += 8) rect(g, x, y, 3, 4, mixc(AMB.a, Vb[1], 0.3));
      for (const s of level.steps) {
        concrete(g, s.x, PY - s.h, s.w, s.h, 130 + s.x);
        rect(g, s.x, PY - s.h, s.w, 1, Vb[8]);
        hazard(g, s.x, PY - s.h + 2, s.w, 2, Vb[4], Vb[1]);
      }
      const t = level.term;
      terminal(g, t.x, t.y, t.w, t.h, 131);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      let linked = 0;
      let counted = 0;
      for (const t of level.towers) {
        if (!t.on && Math.abs(ch.x - t.x - t.w / 2) < 40) {
          t.on = true;
          sound(play, COMPLEX_SOUNDS.tower, stepPitch(level.towers.indexOf(t)));
          const { PY } = level.geometry;
          if (t.label)
            landmark(play, {
              id: `tower-${t.i}`,
              text: t.label,
              x: t.x + t.w / 2,
              y: PY,
              top: PY - t.h - ROOF,
              reach: t.w / 2 + 4,
              ...(t.href && { href: t.href }),
              ...(t.i >= READ_LIST && { unlisted: true }),
            });
        }
        if (t.on) {
          t.lit = Math.min(1, t.lit + dt * 1.4);
          linked++;
          counted += t.projects;
        }
      }
      level.layerShare = IDLE + (1 - IDLE) * (linked / Math.max(1, level.towers.length));
      if (level.done) return;
      if (level.towers.length > 0) level.counted = counted;
      if (linked >= level.towers.length) {
        level.done = true;
        glitch(play, 2);
        toast(play, 'Network lit');
        sound(play, COMPLEX_SOUNDS.lit);
      }
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, { T }: Frame<Play>) {
      const { PY } = level.geometry;
      const Hm = level.home;
      const hx = Hm.x + Hm.w / 2;
      const hy = PY - Hm.h - 15;
      for (const t of level.towers) {
        const u = eo(t.lit);
        if (u <= 0) continue;
        dlink(g, hx, hy, t.x + t.w / 2, PY - t.h - 3, mixc(Vb[6], AMB.b, 0.8), u);
        if (u > 0.9) {
          const r = rng(t.i);
          for (let k = 0; k < t.people; k++)
            rect(g, t.x + 3 + Math.floor(r() * (t.w - 6)), PY - t.h + 6 + Math.floor(r() * (t.h - 14)), 2, 3, AMB.a);
        }
        bead(g, t.x + t.w / 2, PY - t.h - 3, AMB.a, 1);
      }
      bead(g, hx, hy, Vb[11], 2);
      const linked = level.towers.filter((t) => t.on).length;
      const all = Math.max(1, level.towers.length);
      termFill(g, level.term, level.towers.length ? linked : all, all, AMB.a, T);
    },
    glow(frame) {
      const { W, cx } = frame;
      const { PY, pad } = level.geometry;
      const Hm = level.home;
      glowAt(frame, Hm.x + Hm.w / 2 - cx, PY - Hm.h - 15, Math.round(W * 0.05), AMB.b, 0.3);
      for (const t of level.towers) {
        const u = eo(t.lit);
        if (u > 0) glowAt(frame, t.x + t.w / 2 - cx, PY - t.h / 2, Math.round(W * 0.04), AMB.a, 0.18 * u);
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
      const { X, W, H, cx } = frame;
      const { LW, PY, pad } = level.geometry;
      mist(frame, cx, PY - H * 0.25, H * 0.12, '#3a2a48', 0.1, 1.5, 151, 0.3);
      X.globalCompositeOperation = 'lighter';
      for (let x = 40; x < LW; x += 70) {
        const sx = x + 7 - cx;
        if (sx > -30 && sx < W + 30) glowAt(frame, sx, level.ceil + 2, Math.round(W * 0.05), AMB.a, 0.16);
      }
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
