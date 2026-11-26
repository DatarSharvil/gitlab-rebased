// Ported from kit 2026-11-08: level 8, Beacons (game.js 787-811).
import { rng } from '~/shared/seededRandom';
import { CHANGES, type Noun, nounOf } from '../../levelCopy';
import type { Beacon } from '../../levelObjects';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, shade, soft, stars } from '../atmosphere';
import { BEACONS_SOUNDS, beaconPitch } from '../beaconsSound';
import { type Declared, declared, glitch, type Level, landmark, type Play, sound } from '../engine';
import { bush, canopy, grass } from '../foliage';
import { contextOf } from '../kitDither';
import { AMB, B, eo, type Foliage, MOSS, mixc, NIGHT_V, rgba, SKY_N2, TAU, TERR, type Trunk, Vb } from '../kitPalette';
import type { Frame } from '../level';
import { FIRE_G, flame, masonry, padDraw, rock, type Screen, slab, termFill, terminal, wrapVine } from '../materials';
import { type G2, rect } from '../paint';
import { digits } from '../pixelType';
import {
  cliff,
  drawFar,
  drawShimmer,
  type Far,
  farPlanes,
  ledge,
  type Sky,
  skyBuild,
  washAll,
  wrapX,
} from '../scenery';
import { RW } from '../view';

export interface Pillar {
  x: number;
  h: number;
  n: number;
  heat: number;
  i: number;
  label: string;
  on: boolean;
  lit: number;
}

interface Ledge {
  x: number;
  w: number;
  h: number;
}

export interface BeaconsLevel extends Level {
  beacons: Pillar[];
  ledge: Ledge;
  term: Screen;
  counted: number;
}

interface Backdrop {
  sky: Sky;
  far: Far;
  fgc: HTMLCanvasElement;
}

const HAZE = '#5a3a6e';
const FG_V: Foliage = { o: '#04040f', d: '#060612', m: '#080816', l: '#0a0a1c', t: '#0a0a1c' };
const FG_T: Trunk = { o: '#04040f', d: '#060612', m: '#080816' };
const BASE = 26;
const RISE = 9;
const NUMBER_DROP = 5;
const FLAME_TOP = 22;

export const beaconLabel = ({ name, merged, projects }: Beacon, i: number, noun: Noun) => {
  const named = name ?? `project ${i + 1}`;
  return `${projects > 1 ? `${named} and ${projects - 1} more` : named} · ${merged} ${nounOf(merged, noun)}`;
};

/** How much of the flames' sound burns before any beacon is lit: the deck's own torches. */
const EMBERS = 0.25;

export const beacons = (
  story: Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy' | 'noun'>,
): Declared<BeaconsLevel> => {
  const rows = story.objects?.beacons ?? [];
  const projects = story.copy.counter?.total ?? rows.reduce((sum, row) => sum + row.projects, 0);
  let backdrop: Backdrop | null = null;
  const level: BeaconsLevel = declared({
    id: story.id,
    kitId: 8,
    name: story.name,
    moteN: 0.6,
    ambient: BEACONS_SOUNDS.ambient,
    layer: BEACONS_SOUNDS.flames,
    layerShare: EMBERS,
    beacons: [],
    ledge: { x: 0, w: 0, h: 0 },
    term: { x: 0, y: 0, w: 0, h: 0 },
    counted: 0,
    layout(H) {
      const LW = Math.round(RW * 1.9);
      const HOR = Math.round(H * 0.46);
      const PY = HOR + Math.round(H * 0.14);
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const nb = rows.length;
      const span = Math.min(0.66, 0.08 * nb + 0.1);
      const most = Math.max(1, ...rows.map(({ merged }) => merged));
      const rise = Math.min(RISE, (PY - Math.round(H * 0.3) - BASE) / most);
      level.beacons = rows.map((row, i) => {
        const h = BASE + Math.round(row.merged * rise);
        return {
          x: Math.round(LW * (0.47 - span / 2 + (nb > 1 ? i / (nb - 1) : 0.5) * span)),
          h,
          n: row.merged,
          heat: (h - BASE) / RISE,
          i,
          label: beaconLabel(row, i, story.noun ?? CHANGES),
          on: false,
          lit: 0,
        };
      });
      level.ledge = { x: Math.round(LW * 0.5) - 14, w: 28, h: 34 };
      level.term = { x: Math.round(LW * 0.9) - 26, y: PY - 96, w: 52, h: 40 };
      level.counted = 0;
      const ld = level.ledge;
      return {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: level.term.x, x1: pad.x, y: PY },
        plats: [
          { x: 36, w: LW - 96, y: PY, g: true },
          { x: ld.x, w: ld.w, y: PY - ld.h },
        ],
        collectible: null,
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, view) {
      const { W, H } = view;
      const { LW, LH, HOR, PY, pad } = level.geometry;
      const V = NIGHT_V;
      const sky = skyBuild(canvasOf, level.kitId, W, SKY_N2, HOR + 1, null, null);
      const far = farPlanes(canvasOf, level.kitId, view, 888, HAZE, HOR, true);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      cliff(g, 0, 36, LH, 81, false, V);
      cliff(g, LW - 60, 60, LH, 82, false, V);
      const deck = Math.round(H * 0.1);
      slab(g, 36, PY, LW - 96, deck, 4, 0.08, AMB, TERR);
      masonry(g, 36, PY + 4, LW - 96, deck - 4, 83, { base: Vb[3], dark: Vb[2], lite: Vb[4], moss: MOSS[0] });
      rect(g, 36, PY, LW - 96, 1, Vb[7]);
      grass(g, 40, LW - 64, PY, 84, V, 0.5, '#b3ade2');
      rock(g, 36, PY + deck, LW - 96, H, 85, { base: Vb[0], lite: Vb[1], dark: '#050518', moss: 0.04 });
      const ld = level.ledge;
      const rg = rng(86);
      for (let x = 44; x < LW - 80; x += 26 + Math.floor(rg() * 40))
        if (!level.beacons.some((b) => Math.abs(x - b.x) < 16) && Math.abs(x - ld.x - 14) > 26)
          bush(g, x, PY, 12 + Math.floor(rg() * 18), 6 + Math.floor(rg() * 10), 860 + x, V, 0.6);
      for (const b of level.beacons) {
        const top = PY - b.h;
        rect(g, b.x - 2, top, 5, b.h, Vb[3]);
        rect(g, b.x - 2, top, 1, b.h, Vb[5]);
        rect(g, b.x + 2, top, 1, b.h, Vb[2]);
        rect(g, b.x - 6, top - 7, 13, 7, Vb[2]);
        rect(g, b.x - 5, top - 6, 11, 5, Vb[0]);
        rect(g, b.x - 6, top - 8, 13, 1, Vb[5]);
        for (let y = top + 8; y < PY - 4; y += 10) rect(g, b.x - 3, y, 7, 1, Vb[2]);
        wrapVine(g, b.x - 3, top + 6, 7, b.h - 8, 870 + b.i, V);
        digits(g, String(b.n), b.x - 1, PY + NUMBER_DROP, 1, Vb[7]);
      }
      ledge(g, ld.x, PY - ld.h, ld.w, AMB, PY);
      const t = level.term;
      terminal(g, t.x, t.y, t.w, t.h, 87);
      padDraw(g, pad.x, PY, pad.w);
      const fgc = canvasOf(W * 2, H);
      canopy(contextOf(fgc), 0, W * 2, H * 0.1, 880, FG_V, FG_T);
      const built = { mid, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      backdrop = { sky, far, fgc };
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      let n = 0;
      let counted = 0;
      const { PY } = level.geometry;
      for (const b of level.beacons) {
        if (!b.on && ch.x > b.x - 14) {
          b.on = true;
          glitch(play, 1);
          const href = rows[b.i]?.href;
          landmark(play, {
            id: `beacon-${b.i}`,
            text: b.label,
            x: b.x,
            y: PY,
            top: PY - b.h - FLAME_TOP,
            ...(href && { href }),
          });
          const greatest = b.n >= Math.max(...level.beacons.map((other) => other.n));
          sound(play, greatest ? BEACONS_SOUNDS.greatBeacon : BEACONS_SOUNDS.beacon, beaconPitch(b.i));
        }
        if (b.on) {
          b.lit = Math.min(1, b.lit + dt * 1.6);
          n++;
          counted += rows[b.i]?.projects ?? 1;
        }
      }
      level.layerShare = EMBERS + (1 - EMBERS) * (n / Math.max(1, level.beacons.length));
      if (!level.done) {
        level.counted = Math.min(projects, counted);
        if (n >= level.beacons.length) {
          level.done = true;
          sound(play, BEACONS_SOUNDS.lit);
        }
      }
    },
    back(frame) {
      if (!backdrop) return;
      const { X, W, H, cx } = frame;
      const { HOR, PY } = level.geometry;
      X.drawImage(backdrop.sky.sky, 0, 0);
      drawShimmer(frame, backdrop.sky.shm, cx, 0);
      stars(frame, backdrop.sky.stars, 0);
      drawFar(frame, backdrop.far, cx, HOR, PY, backdrop.sky.horizon);
      X.fillStyle = Vb[0];
      X.fillRect(0, PY + 8, W, H);
    },
    live(g: G2, { T }: Frame<Play>) {
      const { PY } = level.geometry;
      for (const b of level.beacons) {
        const t = eo(b.lit);
        if (t <= 0) continue;
        flame(g, b.x, PY - b.h - 7, T, b.i * 3, 0.7 + b.heat * 0.1, FIRE_G);
        digits(g, String(b.n), b.x - 1, PY + NUMBER_DROP, 1, mixc(Vb[7], B.sand, t));
        if (t < 1)
          for (let a = 0; a < 10; a++) {
            const an = (a / 10) * TAU;
            const rr = t * 22;
            rect(g, b.x + Math.cos(an) * rr, PY - b.h - 6 + Math.sin(an) * rr * 0.5, 1, 1, rgba(AMB.b, 1 - t));
          }
      }
      const n = level.beacons.filter((b) => b.on).length;
      termFill(g, level.term, n, level.beacons.length, AMB.a, T);
    },
    glow(frame) {
      const { W, cx } = frame;
      const { PY, pad } = level.geometry;
      for (const b of level.beacons) {
        const t = eo(b.lit);
        if (t > 0) glowAt(frame, b.x - cx, PY - b.h - 8, Math.round(W * (0.045 + b.heat * 0.007)), B.gold, 0.5 * t);
      }
      glowAt(frame, level.term.x + 26 - cx, level.term.y + 20, Math.round(W * 0.05), AMB.a, 0.18);
      glowAt(frame, pad.x + 15 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, cx }) {
      if (!backdrop) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(backdrop.fgc, Math.round(o), 0);
      X.drawImage(backdrop.fgc, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, cx } = frame;
      const { HOR, PY, pad } = level.geometry;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, HAZE, 0.22, 'down');
      mist(frame, cx, PY - 4, 10, '#6a5f9a', 0.16, 2, 131, 0.6);
      mist(frame, cx, H * 0.86, 10, '#2a2448', 0.2, 2, 132, 1.2);
      X.globalCompositeOperation = 'lighter';
      for (const b of level.beacons) {
        const t = eo(b.lit);
        if (t > 0) soft(frame, b.x - cx, PY - b.h - 8, W * 0.12, B.gold, 0.12 * t);
      }
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
