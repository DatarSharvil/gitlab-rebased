// Ported from kit 2026-11-08: level 10, Stilt village (game.js 813-843).
import { rng } from '~/shared/seededRandom';
import { counted as countOf } from '../../phrases';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, shade, soft, stars } from '../atmosphere';
import { type Declared, declared, glitch, type Level, landmark, type Play, sound, toast } from '../engine';
import { bush } from '../foliage';
import { contextOf } from '../kitDither';
import { AMB, B, eo, mixc, NIGHT_V, Vb, WOOD } from '../kitPalette';
import type { Frame, Plat } from '../level';
import { padDraw, rock, type Screen, slab, termFill, terminal } from '../materials';
import { type G2, rect } from '../paint';
import { stepPitch } from '../runnerSound';
import {
  cliff,
  drawFar,
  drawShimmer,
  type Far,
  farPlanes,
  nearBank,
  type Sky,
  skyBuild,
  washAll,
  waterC,
  wrapX,
} from '../scenery';
import { STILT_VILLAGE_SOUNDS } from '../stiltVillageSound';
import { RW } from '../view';
import { drawSplash, waterFall } from '../water';

export interface House {
  x: number;
  w: number;
  h: number;
  v: number;
  cols: number;
  i: number;
  on: boolean;
  lit: number;
}

export interface StiltVillageLevel extends Level {
  houses: House[];
  term: Screen;
  lit: number;
  counted: number;
}

interface Backdrop {
  sky: Sky;
  far: Far;
  bank: HTMLCanvasElement;
}

const WARM_SKY = ['#1d2153', '#362676', '#7862c8', '#b05a80', '#e8a070'] as const;
const HAZE = '#8a5a70';
const ROOFLINE = [0, 9, 4, 13, 2, 7] as const;
const GAP = 30;
const PER_DECK = 3;
const ROOF = 18;

const houseOf = (v: number, i: number): House => {
  const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(v))));
  const rows = Math.ceil(v / cols);
  return {
    x: 0,
    w: cols * 7 + 8,
    h: rows * 7 + 14 + (ROOFLINE[i % ROOFLINE.length] ?? 0),
    v,
    cols,
    i,
    on: false,
    lit: 0,
  };
};

const closestLabel = ({ username, exchanges }: { username: string; exchanges: number }) =>
  `@${username} · ${countOf(exchanges, 'exchange')}`;

const litOf = (house: House) => Math.round(eo(house.lit) * house.v);

export const stiltVillage = (
  story: Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy' | 'closest'>,
): Declared<StiltVillageLevel> => {
  const windows = story.objects?.windows ?? { per: 1, counts: [story.copy.counter?.total ?? 1] };
  const total = story.copy.counter?.total ?? windows.counts.reduce((sum, v) => sum + v, 0) * windows.per;
  const panes = windows.counts.reduce((sum, v) => sum + v, 0);
  const teammates = story.objects?.teammates ?? [];
  const residentOf = (i: number) => {
    const teammate = teammates[i];
    if (!teammate) return i === 0 && story.closest ? closestLabel(story.closest) : undefined;
    const who = teammate.others ? `@${teammate.username} and ${teammate.others} more` : `@${teammate.username}`;
    return `${who} · ${countOf(teammate.exchanges, 'exchange')}`;
  };
  let backdrop: Backdrop | null = null;
  const level: StiltVillageLevel = declared({
    id: story.id,
    kitId: 10,
    name: story.name,
    moteN: 0.5,
    ambient: STILT_VILLAGE_SOUNDS.ambient,
    houses: [],
    term: { x: 0, y: 0, w: 0, h: 0 },
    lit: 0,
    counted: 0,
    layout(H) {
      const LW = Math.round(RW * 2.7);
      const HOR = Math.round(H * 0.46);
      const PY = HOR + Math.round(H * 0.14);
      const pad = { x: LW - 60 - 50, w: 30, y: PY };
      const houses = windows.counts.map(houseOf);
      const n = houses.length;
      const x0 = 100;
      const x1 = LW - 140;
      const gaps = Math.floor((n - 1) / PER_DECK);
      const tw = houses.reduce((sum, h) => sum + h.w, 0);
      const sp = Math.max(6, (x1 - x0 - tw - gaps * GAP) / Math.max(1, n - 1));
      let x = x0;
      houses.forEach((h, i) => {
        h.x = Math.round(x);
        x += h.w + sp;
        if (i % PER_DECK === PER_DECK - 1 && i < n - 1) x += GAP;
      });
      const plats: Plat[] = [{ x: 36, w: x0 - 36 - 4, y: PY, g: true }];
      let dx0 = x0 - 4;
      houses.forEach((h, i) => {
        if (i % PER_DECK !== PER_DECK - 1 || i >= n - 1) return;
        const end = h.x + h.w + 6;
        plats.push({ x: dx0, w: end - dx0, y: PY, g: true });
        dx0 = end + GAP;
      });
      plats.push({ x: dx0, w: LW - 60 - dx0, y: PY, g: true });
      const hr = houses[Math.min(9, n - 1)] as House;
      plats.push({ x: hr.x - 2, w: hr.w + 4, y: PY - hr.h - 8 });
      const term = { x: Math.round(LW * 0.93) - 26, y: PY - 96, w: 52, h: 40 };
      level.houses = houses;
      level.term = term;
      level.lit = 0;
      level.counted = 0;
      return {
        LW,
        LH: H,
        HOR,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: term.x - 40, x1: pad.x, y: PY },
        plats,
        collectible: {
          x: hr.x + hr.w / 2,
          y: PY - hr.h - 8 - 13,
          ledgeY: PY - hr.h - 8,
          seed: 0,
          got: false,
          seen: 0,
          i: 0,
        },
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, view) {
      const { W, H } = view;
      const { LW, HOR, PY, pad, plats } = level.geometry;
      const V = NIGHT_V;
      const sky = skyBuild(
        canvasOf,
        level.kitId,
        W,
        WARM_SKY,
        HOR + 1,
        [Math.round(W * 0.66), Math.round(HOR * 0.3), Math.round(Math.min(W, H) * 0.05)],
        null,
      );
      const far = farPlanes(canvasOf, level.kitId, view, 889, HAZE, HOR, true);
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      cliff(g, 0, 36, H, 101, false, V);
      cliff(g, LW - 60, 60, H, 102, true, V);
      for (const p of plats) {
        if (!p.g) continue;
        slab(g, p.x, PY, p.w, 9, 3, 0, AMB, WOOD);
        for (let k = p.x + 3; k < p.x + p.w - 2; k += 7) rect(g, k, PY + 1, 1, 2, WOOD.s);
        for (let k = p.x + 4; k < p.x + p.w - 2; k += 26) {
          rect(g, k, PY + 9, 2, PY * 0.1, Vb[0]);
          rect(g, k, PY + 9, 1, PY * 0.1, Vb[2]);
        }
      }
      for (const h of level.houses) {
        const top = PY - h.h - 8;
        rect(g, h.x, top, h.w, h.h + 8, WOOD.f);
        rect(g, h.x, top, h.w, 1, WOOD.edge);
        rect(g, h.x, top, 1, h.h + 8, WOOD.t);
        for (let y = top + 3; y < PY; y += 5) rect(g, h.x + 1, y, h.w - 2, 1, WOOD.s);
        for (let i = 0; i < 4; i++) {
          const ry = top - i * 2;
          const ex = i * 3;
          rect(g, h.x - 5 + ex, ry, h.w + 10 - ex * 2, 2, i % 2 ? Vb[3] : Vb[4]);
          rect(g, h.x - 5 + ex, ry, h.w + 10 - ex * 2, 1, Vb[6]);
        }
        for (let j = 0; j < h.v; j++) {
          const q = j % h.cols;
          const r = Math.floor(j / h.cols);
          rect(g, h.x + 4 + q * 7, top + 6 + r * 7, 5, 5, Vb[1]);
        }
        rect(g, h.x + h.w / 2 - 3, PY - 12, 6, 12, Vb[0]);
        rect(g, h.x + h.w / 2 - 2, PY - 11, 4, 11, mixc(AMB.d, Vb[0], 0.5));
        rect(g, h.x - 3, PY, 3, PY * 0.1, Vb[1]);
        rect(g, h.x + h.w, PY, 3, PY * 0.1, Vb[1]);
      }
      const stacks = canvasOf(LW, PY + 9);
      const SG = contextOf(stacks);
      const rk = rng(103);
      for (let i = 0; i < 10; i++) {
        const x = Math.round(LW * (0.05 + i * 0.1) + rk() * 30);
        const w = 8 + Math.round(rk() * 14);
        const h = Math.round(H * (0.06 + rk() * 0.18));
        rock(SG, x, PY + 8 - h, w, h, 560 + i, { base: Vb[1], lite: Vb[3], dark: Vb[0], moss: 0.1 });
        bush(
          SG,
          x - 4,
          PY + 8 - h - 2,
          w + 8,
          6,
          580 + i,
          { o: '#0c0a20', d: '#1a1436', m: '#2a2050', l: '#3a3066', t: '#3a3066' },
          0.6,
        );
      }
      const t = level.term;
      terminal(g, t.x, t.y, t.w, t.h, 104);
      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, stacks, horizon: sky.horizon, wash: sky.wash };
      washAll(built);
      backdrop = { sky, far, bank: nearBank(canvasOf, W, H, 105) };
      return { ...built, wat: waterC(canvasOf, view, PY, '#5a3a6e') };
    },
    step(dt, play) {
      const ch = play.runner;
      const { PY } = level.geometry;
      let lit = 0;
      for (const h of level.houses) {
        if (!h.on && ch.x > h.x - 30) {
          h.on = true;
          const text = residentOf(h.i);
          if (text)
            landmark(play, {
              id: `house-${h.i}`,
              text,
              x: h.x + h.w / 2,
              y: PY,
              top: PY - h.h - ROOF,
              reach: h.w / 2,
              ...(teammates[h.i]?.href && { href: teammates[h.i]?.href }),
            });
          if (h.i === 0 && story.closest) sound(play, STILT_VILLAGE_SOUNDS.closest);
          else sound(play, STILT_VILLAGE_SOUNDS.house, stepPitch(h.i));
        }
        if (h.on) {
          h.lit = Math.min(1, h.lit + dt * 0.9);
          lit += litOf(h);
        }
      }
      level.lit = lit;
      if (!level.done) {
        level.counted = Math.min(total, lit * windows.per);
        if (lit >= panes) {
          level.done = true;
          glitch(play, 2);
          toast(play, 'Village lit');
          sound(play, STILT_VILLAGE_SOUNDS.lit);
        }
      }
      waterFall(play, dt, level.geometry.PY + 12, { splash: STILT_VILLAGE_SOUNDS.splash });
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
    },
    live(g: G2, frame: Frame<Play>) {
      const { T } = frame;
      const { PY } = level.geometry;
      for (const h of level.houses) {
        if (!h.on) continue;
        const top = PY - h.h - 8;
        const k = eo(h.lit) * h.v;
        const closest = h.i === 0;
        for (let j = 0; j < h.v && j < k; j++) {
          const q = j % h.cols;
          const r = Math.floor(j / h.cols);
          const fl = 0.8 + 0.2 * Math.sin(T * 4 + j + h.i);
          rect(g, h.x + 4 + q * 7, top + 6 + r * 7, 5, 5, mixc(Vb[1], closest ? B.r300 : B.gold, fl));
          rect(g, h.x + 5 + q * 7, top + 7 + r * 7, 3, 1, mixc(Vb[1], closest ? B.r200 : B.sand, fl));
        }
      }
      termFill(g, level.term, level.lit, panes, AMB.a, T);
      drawSplash(g, frame, PY + 4);
    },
    glow(frame) {
      const { W, cx } = frame;
      const { PY, pad } = level.geometry;
      for (const h of level.houses) {
        const t = eo(h.lit);
        if (t > 0)
          glowAt(
            frame,
            h.x + h.w / 2 - cx,
            PY - h.h / 2 - 6,
            Math.round(W * 0.05),
            h.i === 0 ? B.r300 : B.gold,
            0.35 * t,
          );
      }
      glowAt(frame, pad.x + 15 - cx, PY + 2, Math.round(W * 0.04), Vb[10], 0.16);
    },
    fg({ X, W, cx }) {
      if (!backdrop) return;
      const o = wrapX(-cx * 1.4, W * 2);
      X.drawImage(backdrop.bank, Math.round(o), 0);
      X.drawImage(backdrop.bank, Math.round(o + W * 2), 0);
    },
    atm(frame) {
      const { X, W, H, cx } = frame;
      const { HOR, PY, pad } = level.geometry;
      shade(frame, 0, HOR - H * 0.06, W, H * 0.14, HAZE, 0.2, 'down');
      mist(frame, cx, PY + 6, 10, '#9a7fb0', 0.16, 3, 141, 0.6);
      mist(frame, cx, PY + 18, 9, '#5a4f90', 0.16, 5, 142, 0.9);
      mist(frame, cx, H * 0.84, 10, '#2a2448', 0.2, 2, 143, 1.2);
      const moon = backdrop?.sky.moon;
      if (moon) soft(frame, moon[0], moon[1], Math.min(W, H) * 0.2, '#d0a0b0', 0.14);
      X.globalCompositeOperation = 'lighter';
      for (const h of level.houses) {
        const t = eo(h.lit);
        if (t > 0) soft(frame, h.x + h.w / 2 - cx, PY - h.h / 2, W * 0.08, AMB.a, 0.06 * t);
      }
      soft(frame, pad.x + 15 - cx, PY, W * 0.06, Vb[10], 0.08);
      X.globalCompositeOperation = 'source-over';
    },
  });
  return level;
};
