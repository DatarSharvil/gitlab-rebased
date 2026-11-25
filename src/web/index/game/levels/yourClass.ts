// Ported from kit 2026-11-08: level 13, Your class (game.js 912-986).
import { rng } from '~/shared/seededRandom';
import type { Archetype } from '../../archetype';
import { type Phrase, plural, spoken } from '../../phrases';
import type { StoryLevel } from '../../storyLevels';
import { beam, glowAt, mist, rays, soft } from '../atmosphere';
import { emblemRelic } from '../end/emblemArt';
import { announce, collected, glitch, type Level, type Play, sound, toast } from '../engine';
import { bay, contextOf, ditherV } from '../kitDither';
import { AMB, B, COLD, clamp, eo, HC, type Hex, mixc, NIGHT_V, rgba, STONE, TAU, Vb } from '../kitPalette';
import { COLLECTIBLES, type Frame, type LevelGeometry } from '../level';
import { captionOf } from '../levelText';
import { concrete, hazard, m4, PLATE, PT, padDraw, plating, slab } from '../materials';
import { type G2, rect } from '../paint';
import { digits } from '../pixelType';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';
import { YOUR_CLASS_SOUNDS } from '../yourClassSound';

interface Plinth {
  x: number;
  w: number;
  h: number;
}

interface Gate {
  x: number;
  w: number;
  h: number;
  open: number;
}

interface Arm {
  x: number;
  s: number;
}

interface Belt {
  x0: number;
  x1: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Cabinet extends Box {
  s: number;
}

interface Led {
  x: number;
  y: number;
  ph: number;
}

interface Backdrop {
  leds: Led[];
  cabs: Cabinet[];
  frame: { x: number; y: number };
  rail: { x0: number; x1: number; y: number };
  panel: Box;
  tiles: { x: number; y: number }[];
  doors: HTMLCanvasElement;
}

export interface YourClassLevel extends Level {
  archetype: Archetype | null;
  className: string | null;
  plinth: Plinth;
  gate: Gate;
  ledge: { x: number; w: number; h: number };
  arms: Arm[];
  belts: Belt[];
  beltY: number;
  ceil: number;
  asm: number;
  rev: number;
  flash: number;
  flare: number;
  handed: boolean;
  handoff: number;
}

export const RELIC = [
  '.OOOOOOOOOOO.',
  'OXXXXXHXXXXXO',
  'OXXXXXHXXXXXO',
  'OXXXXXHXXXXXO',
  'OHHHHHHHHHHHO',
  'OXXXXXHXXXXXO',
  'OXXXXXHXXXXXO',
  '.OXXXXHXXXXO.',
  '.OXXXXHXXXXO.',
  '..OXXXHXXXO..',
  '...OXXHXXO...',
  '....OXHXO....',
  '.....OXO.....',
  '......O......',
];

const LILAC = '#a997e1';
const PALE = '#e1daf7';
const PS = 5;
const TILES = 14;
const HANDOFF = 0.42;

/** The kit's relic inks, the same for every archetype: the shape says which class it is, not the colour. */
export const RELIC_INKS: { X: Hex; H: Hex } = { X: LILAC, H: PALE };

/** The relic the plinth prints: the archetype's emblem, or with no archetype the kit's neutral shield. */
export const relicOf = (archetype: Archetype | null): readonly string[] =>
  archetype ? emblemRelic(archetype.key) : RELIC;

/** Width of a line in the 3×5 pixel face at scale 1: every character advances four pixels. */
const textW = (text: string) => Math.max(0, text.length * 4 - 1);

/** The two tallies under the relic, worded so the bars say what they count. */
export const tallyRows = (reviews: number, changes: number) => [
  { count: reviews, label: `${reviews} ${plural(reviews, 'review')}`.toUpperCase() },
  { count: changes, label: `${changes} ${plural(changes, 'change')}`.toUpperCase() },
];

/** Why the class fits: the larger tally per one of the smaller, or nothing when either is zero. */
export const ratioLine = (reviews: number, changes: number): string => {
  if (reviews <= 0 || changes <= 0) return '';
  const [more, less, of] =
    reviews >= changes ? ['review', 'change', reviews / changes] : ['change', 'review', changes / reviews];
  const n = Number(of.toFixed(1));
  return `${n} ${plural(n, more)} for every ${less}`.toUpperCase();
};

/** Blocks in a tally's bar: a count above zero keeps at least one, so no worded row sits on an empty bar. */
export const barsFor = (count: number, per: number) => (count > 0 ? Math.max(1, Math.round(count / per)) : 0);

const figureOf = (phrases: readonly Phrase[] | undefined) => {
  const [first] = phrases ?? [];
  return typeof first === 'object' ? Number(first.figure ?? 0) : 0;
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

/** How far the music is pulled back as the room dims for the reveal: nearly all of it. */
const HUSH = 1;

export const yourClass = (story: StoryLevel): YourClassLevel => {
  const archetype = 'archetype' in story ? story.archetype : null;
  const className = archetype ? archetype.title.replace(/^The /, '') : null;
  const ink = RELIC_INKS;
  const relic = relicOf(archetype);
  const reviews = figureOf(story.copy.tally?.[0]);
  const changes = figureOf(story.copy.tally?.[1]);
  let backdrop: Backdrop | null = null;
  const level: YourClassLevel = {
    id: story.id,
    kitId: 13,
    name: story.name,
    moteN: 0.5,
    ambient: YOUR_CLASS_SOUNDS.ambient,
    ambientShare: 1,
    layer: YOUR_CLASS_SOUNDS.assembly,
    layerShare: 0,
    geometry: empty,
    archetype,
    className,
    plinth: { x: 0, w: 124, h: 16 },
    gate: { x: 0, w: 80, h: 0, open: 0 },
    ledge: { x: 0, w: 26, h: 30 },
    arms: [],
    belts: [],
    beltY: 0,
    ceil: 0,
    asm: 0,
    rev: 0,
    flash: 0,
    flare: 0,
    handed: false,
    handoff: 0,
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
    layout(H) {
      const LW = Math.round(RW * 2.1);
      const PY = Math.round(H * 0.72);
      level.ceil = Math.round(H * 0.12);
      level.plinth = { x: Math.round(LW * 0.44), w: 124, h: 16 };
      level.asm = 0;
      level.counted = 0;
      level.rev = 0;
      level.flash = 0;
      level.flare = 0;
      level.handed = false;
      level.handoff = 0;
      level.reveal = undefined;
      level.captionHeld = false;
      level.gate = { x: Math.round(LW * 0.8), w: 80, h: Math.round(H * 0.5), open: 0 };
      const pad = { x: level.gate.x + 25, w: 30, y: PY };
      level.ledge = { x: Math.round(LW * 0.2), w: 26, h: 30 };
      level.arms = [
        { x: Math.round(LW * 0.1), s: 0 },
        { x: Math.round(LW * 0.3), s: 1 },
        { x: Math.round(LW * 0.66), s: 2 },
      ];
      level.belts = [
        { x0: 60, x1: level.plinth.x - 130 },
        { x0: level.plinth.x + 140, x1: level.gate.x - 60 },
      ];
      level.beltY = PY - 78;
      const ld = level.ledge;
      level.geometry = {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn: { x: 60, y: PY },
        pad,
        padRun: { x0: level.plinth.x + 90, x1: pad.x, y: PY },
        padOff: true,
        plats: [
          { x: 30, w: LW - 90, y: PY, g: true },
          { x: ld.x, w: ld.w, y: PY - ld.h },
        ],
        collectible: null,
        emit: [
          { x: level.plinth.x, y: PY - 60, r: 30, rate: 0, c: ink.X },
          { x: pad.x + 15, y: PY - 6, r: 12, rate: 0, c: Vb[10] },
        ],
      };
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad } = level.geometry;
      const { ceil, plinth: P, gate: Gt } = level;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: level.kitId, LW, PY, H }, g, 171, NIGHT_V, ceil, true);
      const r = rng(177);
      const cy = ceil + 28;
      const leds: Led[] = [];
      rect(g, 0, cy, LW, 3, Vb[1]);
      rect(g, 0, cy, LW, 1, Vb[4]);
      rect(g, 0, cy + 6, LW, 2, Vb[1]);
      for (let x = 40; x < LW; x += 90 + Math.floor(r() * 60)) {
        rect(g, x, cy - 4, 12, 12, Vb[2]);
        rect(g, x, cy - 4, 12, 1, Vb[4]);
        rect(g, x + 2, cy - 2, 8, 2, Vb[0]);
        leds.push({ x: x + 3, y: cy + 1, ph: r() * TAU });
        if (r() < 0.5) {
          rect(g, x + 5, cy + 8, 2, PY - cy - 8, Vb[1]);
          rect(g, x + 5, cy + 8, 1, PY - cy - 8, Vb[2]);
        }
      }
      rect(g, 0, ceil + 4, LW, 4, Vb[2]);
      rect(g, 0, ceil + 4, LW, 1, Vb[5]);
      for (let x = 20; x < LW; x += 60) rect(g, x, ceil + 8, 2, 4, Vb[3]);
      const cabs: Cabinet[] = [];
      for (let x = 100; x < LW - 120; x += 160 + Math.floor(r() * 120)) {
        if (Math.abs(x - P.x) < 120 || Math.abs(x - Gt.x - 40) < 90) continue;
        const w = 30 + Math.floor(r() * 18);
        const h = 70 + Math.floor(r() * 30);
        rect(g, x, PY - h, w, h, Vb[1]);
        rect(g, x, PY - h, w, 2, Vb[4]);
        rect(g, x + 1, PY - h + 2, 1, h - 2, Vb[3]);
        rect(g, x + w - 2, PY - h + 2, 2, h - 2, Vb[0]);
        rect(g, x + 4, PY - h + 8, w - 8, Math.round(h * 0.3), '#07081e');
        for (let y = PY - h * 0.55; y < PY - 8; y += 5) rect(g, x + 5, y, w - 10, 1, Vb[2]);
        hazard(g, x, PY - 4, w, 4, Vb[4], Vb[1]);
        cabs.push({ x: x + 4, y: PY - h + 8, w: w - 8, h: Math.round(h * 0.3), s: x });
      }
      const y = level.beltY;
      for (const b of level.belts) {
        rect(g, b.x0, y, b.x1 - b.x0, 8, Vb[2]);
        rect(g, b.x0, y, b.x1 - b.x0, 1, Vb[5]);
        rect(g, b.x0, y + 8, b.x1 - b.x0, 2, Vb[0]);
        for (let x = b.x0 + 4; x < b.x1; x += 10) rect(g, x, y + 3, 4, 3, Vb[0]);
        for (let x = b.x0 + 8; x < b.x1; x += 70) {
          rect(g, x, y + 10, 4, PY - y - 10, Vb[1]);
          rect(g, x, y + 10, 1, PY - y - 10, Vb[3]);
          rect(g, x - 4, PY - 4, 12, 4, Vb[2]);
        }
        rect(g, b.x0, y - 14, b.x1 - b.x0, 2, Vb[3]);
        for (let x = b.x0; x < b.x1; x += 40) rect(g, x, y - 14, 2, 14, Vb[3]);
        hazard(g, b.x0, y - 18, b.x1 - b.x0, 2, B.gold, Vb[1]);
      }
      for (const a of level.arms) {
        rect(g, a.x - 14, PY - 14, 28, 14, Vb[2]);
        rect(g, a.x - 14, PY - 14, 28, 1, Vb[5]);
        hazard(g, a.x - 16, PY - 3, 32, 3, Vb[4], Vb[1]);
        rect(g, a.x - 6, PY - 22, 12, 8, Vb[3]);
      }
      const rw = (relic[0] ?? '').length * PS;
      const rh = relic.length * PS;
      const fx = P.x - rw / 2;
      const top = PY - P.h - 12 - rh - 30;
      const base = PY - P.h;
      slab(g, P.x - P.w / 2, base, P.w, P.h, 3, 0.05, COLD, STONE);
      hazard(g, P.x - P.w / 2 - 10, PY - 3, P.w + 20, 3, B.gold, Vb[1]);
      rect(g, fx - 8, base - 12, rw + 16, 12, Vb[1]);
      rect(g, fx - 8, base - 12, rw + 16, 1, Vb[5]);
      rect(g, fx - 6, base - 11, rw + 12, 3, Vb[0]);
      for (let x = fx - 6; x < fx + rw + 6; x += 6) rect(g, x, base - 4, 3, 1, Vb[3]);
      for (const rx of [P.x - P.w / 2 + 2, P.x + P.w / 2 - 12]) {
        plating(g, rx, top, 10, base - top, 180 + rx, PLATE);
        rect(g, rx + 4, top + 6, 2, base - top - 12, Vb[0]);
        for (let yy = top + 10; yy < base - 10; yy += 12) rect(g, rx + 3, yy, 4, 1, Vb[4]);
      }
      rect(g, P.x - P.w / 2 + 2, top - 10, P.w - 4, 12, Vb[2]);
      rect(g, P.x - P.w / 2 + 2, top - 10, P.w - 4, 1, Vb[5]);
      rect(g, P.x - P.w / 2 + 6, top - 2, P.w - 12, 2, Vb[0]);
      hazard(g, P.x - P.w / 2 + 2, top - 12, P.w - 4, 2, Vb[4], Vb[1]);
      const pn = { x: P.x + P.w / 2 + 8, y: top + 8, w: 62, h: 64 };
      rect(g, pn.x - 4, pn.y - 4, pn.w + 8, pn.h + 8, Vb[2]);
      rect(g, pn.x - 4, pn.y - 4, pn.w + 8, 1, Vb[5]);
      rect(g, pn.x, pn.y, pn.w, pn.h, '#07081e');
      rect(g, pn.x, pn.y, pn.w, 1, Vb[3]);
      for (let k = 0; k < 4; k++) rect(g, pn.x + pn.w - 6 + k, pn.y + pn.h + 4, 1, base - pn.y - pn.h - 4, Vb[1]);
      rect(g, pn.x - 4, pn.y + pn.h + 4, pn.w + 8, 3, Vb[2]);
      for (const lx of [P.x - P.w / 2 - 10, P.x + P.w / 2 + 2]) {
        rect(g, lx, base, 8, 4, Vb[3]);
        rect(g, lx + 2, base - 2, 4, 2, Vb[2]);
      }
      const ld = level.ledge;
      concrete(g, ld.x, PY - ld.h, ld.w, ld.h, 172);
      rect(g, ld.x, PY - ld.h, ld.w, 1, Vb[8]);
      concrete(g, Gt.x - 16, PY - Gt.h - 10, 16, Gt.h + 10, 192);
      concrete(g, Gt.x + Gt.w, PY - Gt.h - 10, 16, Gt.h + 10, 193);
      concrete(g, Gt.x - 16, PY - Gt.h - 22, Gt.w + 32, 14, 194);
      // After the pillars, so concrete's streak past a 16px pillar's edge stays out of the doorway.
      rect(g, Gt.x, PY - Gt.h, Gt.w, Gt.h, '#0d0e2c');
      g.drawImage(ditherV(canvasOf, Gt.w, Gt.h, [B.bone, B.o300, B.o500, B.o600], 6, 2), Gt.x, PY - Gt.h);
      rect(g, Gt.x - 16, PY - Gt.h - 22, Gt.w + 32, 1, Vb[8]);
      const tiles = Array.from({ length: TILES }, (_, i) => {
        const tile = { x: Gt.x - 12 + i * Math.round((Gt.w + 24) / TILES), y: PY - Gt.h - 18 };
        rect(g, tile.x, tile.y, 5, 6, Vb[1]);
        return tile;
      });
      const doors = canvasOf(Gt.w, Gt.h);
      const dg = contextOf(doors);
      plating(dg, 0, 0, Gt.w, Gt.h, 195, PLATE);
      rect(dg, Gt.w / 2 - 1, 0, 2, Gt.h, Vb[0]);
      hazard(dg, 0, Gt.h - 8, Gt.w, 4, B.gold, Vb[1]);
      for (let yy = 12; yy < Gt.h - 12; yy += 18) {
        rect(dg, 6, yy, Gt.w / 2 - 10, 2, Vb[0]);
        rect(dg, Gt.w / 2 + 4, yy, Gt.w / 2 - 10, 2, Vb[0]);
      }
      padDraw(g, pad.x, PY, pad.w);
      backdrop = {
        leds,
        cabs,
        frame: { x: fx, y: base - 12 - rh },
        rail: { x0: fx, x1: fx + rw, y: top + 2 },
        panel: pn,
        tiles,
        doors,
      };
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      const P = level.plinth;
      const { PY, emit } = level.geometry;
      const [print, beamIn] = emit;
      if (!level.done) {
        if (Math.abs(ch.x - P.x) < 110) level.asm = Math.min(1, level.asm + dt * 0.4);
        if (print) print.rate = level.asm > 0 && level.asm < 1 ? 2 : 0;
        level.counted = Math.round(level.asm * 100);
      }
      level.dimK = level.done ? Math.max(0, level.dimK - dt * 0.35) : clamp((level.asm - 0.55) / 0.45) * 0.85;
      level.ambientShare = Math.round((1 - level.dimK * HUSH) * 20) / 20;
      level.layerShare = !level.done && level.asm > 0 ? Math.round((0.3 + 0.7 * level.asm) * 10) / 10 : 0;
      if (!level.done && level.asm >= 1) {
        level.done = true;
        level.flash = play.still ? 0 : 0.12;
        glitch(play, 4);
        sound(play, YOUR_CLASS_SOUNDS.reveal);
        level.rev = 0;
        level.flare = 1;
        level.reveal = className ?? undefined;
        level.captionHeld = className !== null;
        if (print) print.rate = 0;
        const random = play.random;
        for (let i = 0; i < 120; i++)
          level.motes.push({
            x: P.x + (random() - 0.5) * 40,
            y: PY - P.h - 30,
            vx: (random() - 0.5) * 90,
            vy: -30 - random() * 70,
            life: 0,
            ttl: 1.2 + random() * 1.5,
            p: random() * TAU,
            c: HC(random() * 64, play.T),
          });
        const body = spoken(captionOf(story, true).body);
        announce(play, className ? `Your class: ${className}. ${body}` : body);
      }
      if (level.done) {
        level.rev = Math.min(1, level.rev + dt * 0.4);
        level.flash = Math.max(0, level.flash - dt);
        if (level.rev >= 1 && !level.handed) {
          level.handed = true;
          level.reveal = undefined;
          level.handoff = HANDOFF;
        } else if (level.handed && level.captionHeld) {
          level.handoff -= dt;
          if (level.handoff <= 0) {
            level.captionHeld = false;
            if (className) {
              toast(play, `${className} · your class`);
              sound(play, YOUR_CLASS_SOUNDS.named);
            }
          }
        }
        const Gt = level.gate;
        if (level.handed && (Gt.open > 0 || ch.x > Gt.x - 230)) {
          if (Gt.open === 0) {
            glitch(play, 2);
            sound(play, YOUR_CLASS_SOUNDS.gate);
          }
          Gt.open = Math.min(1, Gt.open + dt * 0.3);
          if (Gt.open > 0.6 && level.geometry.padOff) {
            level.geometry.padOff = false;
            if (beamIn) beamIn.rate = 1.6;
            toast(play, 'The gate is open · step into the beam');
            sound(play, YOUR_CLASS_SOUNDS.beam);
          }
        }
      }
      level.flare = Math.max(0, level.flare - dt * 0.4);
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, { T, play }: Frame<Play>) {
      if (!backdrop) return;
      const { PY, pad } = level.geometry;
      const F = backdrop.frame;
      const rows = relic.length;
      const cols = (relic[0] ?? '').length;
      const q = level.asm * rows;
      const layer = Math.min(rows, Math.floor(q));
      const f = q - layer;
      const done = level.done;
      for (const b of level.belts) {
        const sp = (T * 22) % 60;
        for (let x = b.x0 + (sp % 60); x < b.x1 - 8; x += 60) {
          rect(g, x, level.beltY - 7, 10, 7, Vb[3]);
          rect(g, x, level.beltY - 7, 10, 1, Vb[6]);
          rect(g, x + 3, level.beltY - 5, 4, 3, HC(x, T * 0.3));
        }
      }
      for (const a of level.arms) {
        const t = T * 0.6 + a.s * 2.1;
        const a1 = -Math.PI / 2 + Math.sin(t) * 0.7;
        const a2 = a1 + Math.sin(t * 1.3 + 1) * 1.1;
        const x1 = a.x + Math.cos(a1) * 34;
        const y1 = PY - 22 + Math.sin(a1) * 34;
        const x2 = x1 + Math.cos(a2) * 26;
        const y2 = y1 + Math.sin(a2) * 26;
        for (const [col, width] of [
          [Vb[3], 5],
          [Vb[5], 1],
        ] as const) {
          g.strokeStyle = col;
          g.lineWidth = width;
          g.beginPath();
          g.moveTo(a.x, PY - 22);
          g.lineTo(x1, y1);
          g.lineTo(x2, y2);
          g.stroke();
        }
        for (const [jx, jy] of [
          [a.x, PY - 22],
          [x1, y1],
        ] as const) {
          rect(g, jx - 3, jy - 3, 6, 6, Vb[2]);
          rect(g, jx - 1, jy - 1, 2, 2, Vb[7]);
        }
        rect(g, x2 - 2, y2 - 2, 4, 4, Vb[4]);
        rect(g, x2 - 1, y2 - 1, 2, 2, HC(a.s * 20, T));
      }
      for (const cb of backdrop.cabs) {
        const r = rng(Math.floor(T * 4) + cb.s);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 3; j++)
            if (r() < 0.5) rect(g, cb.x + 3 + i * 5, cb.y + 3 + j * 5, 3, 3, r() < 0.8 ? Vb[4] : B.v300);
      }
      for (const l of backdrop.leds) rect(g, l.x, l.y, 2, 2, Math.sin(T * 3 + l.ph) > 0 ? B.mint : Vb[2]);
      for (let y = 0; y < rows; y++) {
        const li = rows - 1 - y;
        if (li > layer) continue;
        const row = relic[y] ?? '';
        for (let x = 0; x < cols; x++) {
          const cell = row[x];
          if (cell === '.') continue;
          if (li === layer && x / cols > f && !done) continue;
          const col = cell === 'O' ? (done ? HC(y * 2 + x, T * 0.6) : Vb[3]) : cell === 'H' ? ink.H : ink.X;
          rect(g, F.x + x * PS, F.y + y * PS, PS, PS, col);
          if (li === layer && !done) rect(g, F.x + x * PS, F.y + y * PS, PS, 1, B.bone);
        }
      }
      const R = backdrop.rail;
      const hx = done ? R.x0 + (Math.sin(T * 0.8) * 0.5 + 0.5) * (R.x1 - R.x0) : Math.round(R.x0 + f * (R.x1 - R.x0));
      const ly = F.y + (rows - 1 - Math.min(layer, rows - 1)) * PS;
      rect(g, hx - 7, R.y, 14, 8, Vb[4]);
      rect(g, hx - 7, R.y, 14, 1, Vb[7]);
      rect(g, hx - 2, R.y + 8, 4, 5, Vb[2]);
      rect(g, hx - 1, R.y + 13, 2, 2, B.v200);
      if (level.asm > 0 && !done) {
        g.fillStyle = rgba(B.v200, 0.6 + 0.3 * Math.sin(T * 30));
        g.fillRect(hx, R.y + 15, 1, ly - R.y - 15);
        g.fillStyle = rgba(B.v200, 0.2);
        g.fillRect(hx - 1, R.y + 15, 3, ly - R.y - 15);
        rect(g, hx - 2, ly - 1, 5, 1, B.bone);
        const rs = rng(Math.floor(T * 25));
        for (let k = 0; k < 7; k++)
          rect(g, hx - 5 + Math.floor(rs() * 11), ly - 2 - Math.floor(rs() * 8), 1, 1, k % 2 ? HC(k * 7, T) : B.bone);
      }
      const pn = backdrop.panel;
      const pct = Math.round(level.asm * 100);
      digits(g, String(pct).padStart(3, ' '), pn.x + 4, pn.y + 5, 2, done ? HC(0, T) : B.v200);
      rect(g, pn.x + 30, pn.y + 5, 1, 10, Vb[3]);
      digits(g, `L${String(layer).padStart(2, '0')}`, pn.x + 34, pn.y + 5, 1, Vb[7]);
      digits(g, `/${TILES}`, pn.x + 34, pn.y + 12, 1, Vb[6]);
      const shown = Math.round(level.asm * TILES);
      for (let i = 0; i < TILES; i++)
        rect(
          g,
          pn.x + 4 + i * 4,
          pn.y + 20,
          3,
          3,
          i < shown ? (i === shown - 1 && Math.floor(T * 6) % 2 ? B.bone : B.v300) : Vb[2],
        );
      for (let i = 0; i < COLLECTIBLES.length; i++)
        m4(g, pn.x + 4 + i * (PT + 1), pn.y + 30, play.got[i] ? HC(i * 8, T * 0.5) : Vb[2]);
      const got = `${String(collected(play)).padStart(2, '0')}/${String(COLLECTIBLES.length).padStart(2, '0')}`;
      digits(g, got, pn.x + 4, pn.y + 40, 1, Vb[7]);
      digits(g, done ? 'DONE' : 'BUILD', pn.x + 4, pn.y + 50, 1, done ? HC(10, T) : B.v200);
      if (!done) {
        g.fillStyle = rgba(B.v200, 0.1);
        g.fillRect(pn.x, pn.y + 1 + Math.floor((T * 16) % (pn.h - 2)), pn.w, 1);
      }
      const Gt = level.gate;
      const op = eo(Gt.open);
      const half = Gt.w / 2;
      const sl = Math.round(half * op);
      if (half - sl > 0) {
        g.drawImage(backdrop.doors, 0, 0, half - sl, Gt.h, Gt.x, PY - Gt.h, half - sl, Gt.h);
        g.drawImage(backdrop.doors, half + sl, 0, half - sl, Gt.h, Gt.x + half + sl, PY - Gt.h, half - sl, Gt.h);
      }
      const on = Math.round(op * TILES);
      backdrop.tiles.forEach((tile, i) => {
        rect(g, tile.x, tile.y, 5, 6, i < on ? mixc(Vb[1], B.o500, 0.8 + 0.2 * Math.sin(T * 3 + i)) : Vb[1]);
        if (i < on) rect(g, tile.x + 1, tile.y + 1, 3, 1, B.o300);
      });
      if (op > 0.3) {
        g.fillStyle = rgba(AMB.b, 0.5 * op);
        for (let x = pad.x + 4; x < pad.x + 26; x += 2)
          if (bay(x, Math.floor(T * 4)) < 0.4) g.fillRect(x, PY - Gt.h, 1, Gt.h);
      }
    },
    glow(frame) {
      const { W, cx } = frame;
      const { PY, pad } = level.geometry;
      const { plinth: P, gate: Gt } = level;
      glowAt(frame, P.x - cx, PY - P.h - 30, Math.round(W * 0.09), ink.X, 0.12 + 0.3 * level.asm + 0.2 * level.rev);
      if (backdrop) {
        const pn = backdrop.panel;
        glowAt(frame, pn.x + pn.w / 2 - cx, pn.y + pn.h / 2, Math.round(W * 0.04), B.v300, 0.16);
      }
      for (const a of level.arms) glowAt(frame, a.x - cx, PY - 40, 8, B.v300, 0.08);
      const op = eo(Gt.open);
      if (op > 0) {
        glowAt(frame, Gt.x + Gt.w / 2 - cx, PY - Gt.h / 2, Math.round(W * (0.08 + 0.16 * op)), B.o500, 0.4 * op);
        glowAt(frame, Gt.x + Gt.w / 2 - cx, PY, Math.round(W * 0.2 * op) + 4, B.o400, 0.25 * op);
        glowAt(frame, pad.x + 15 - cx, PY + 2, Math.round(W * 0.05), Vb[10], 0.2 * op);
      }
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
      const { plinth: P, gate: Gt, ceil } = level;
      const px = P.x - cx;
      const py = PY - P.h - 30;
      mist(frame, cx, PY - H * 0.25, H * 0.12, '#2a2448', 0.1 * (1 - level.dimK), 1.5, 181, 0.3);
      X.globalCompositeOperation = 'lighter';
      soft(frame, px, py, W * 0.14, '#7862c8', 0.06 + 0.12 * level.asm);
      if (level.done) {
        const u = eo(level.rev);
        rays(frame, px, py, W * 0.7, ink.X, 0.07 * u, 11, Math.PI * 1.7, -Math.PI / 2 + Math.sin(T * 0.1) * 0.1);
        soft(frame, px, py, W * 0.3, ink.X, 0.14 * u);
        X.globalCompositeOperation = 'source-over';
        // On the floor under the plinth, clear of the relic; the encoded name sits above the HTML title.
        if (u > 0.5 && !level.handed) {
          const k = (u - 0.5) * 2;
          const rows = tallyRows(reviews, changes);
          const ratio = ratioLine(reviews, changes);
          const per = Math.max(4, Math.ceil(Math.max(reviews, changes) / ((W * 0.5) / PT)));
          const bars = rows.map(({ count }) => barsFor(count, per));
          const labelW = Math.max(...rows.map(({ label }) => textW(label)));
          const xl = Math.round((W - (labelW + 8 + Math.max(...bars) * PT)) / 2);
          const xb = xl + labelW + 8;
          const top = PY + Math.round(H * 0.04);
          const ratioY = top + rows.length * (PT + 3) + 6;
          const bottom = (ratio ? ratioY + 5 : top + rows.length * (PT + 3)) + 8;
          const band = X.createLinearGradient(0, 0, W, 0);
          const ground = rgba(Vb[0], 0.82 * k);
          band.addColorStop(0, 'rgba(0,0,0,0)');
          band.addColorStop(0.2, ground);
          band.addColorStop(0.8, ground);
          band.addColorStop(1, 'rgba(0,0,0,0)');
          X.fillStyle = band;
          X.fillRect(0, PY + 2, W, bottom - PY - 2);
          rows.forEach(({ label }, r) => {
            const y = top + r * (PT + 3);
            digits(X, label, xl + labelW - textW(label), y, 1, rgba(B.v200, k));
            for (let i = 0; i < Math.round((bars[r] ?? 0) * k); i++)
              m4(X, xb + i * PT, y, r === 0 && i % 4 === 3 ? B.bone : B.v300);
          });
          if (ratio) digits(X, ratio, Math.round((W - textW(ratio)) / 2), ratioY, 1, rgba(B.bone, 0.8 * k));
        }
      }
      if (level.flash > 0) {
        X.fillStyle = rgba(B.bone, Math.min(1, level.flash * 9));
        X.fillRect(0, 0, W, H);
      }
      X.globalCompositeOperation = 'lighter';
      const op = eo(Gt.open);
      const gx = Gt.x + Gt.w / 2 - cx;
      const gy = PY - Gt.h / 2;
      if (op > 0) {
        const crack = Math.min(1, op * 3);
        beam(frame, gx, PY - Gt.h, PY, 2 + op * Gt.w * 0.4, B.o300, 0.25 * crack * (1 - op * 0.6));
        soft(frame, gx, gy, W * (0.1 + 0.35 * op), B.o500, 0.22 * op);
        soft(frame, gx, gy, W * (0.05 + 0.2 * op), B.o300, 0.2 * op);
        rays(
          frame,
          gx,
          gy,
          W * (0.3 + 0.7 * op),
          B.o300,
          0.09 * op,
          13,
          Math.PI * 0.9,
          Math.PI + Math.sin(T * 0.07) * 0.05,
        );
        const floor = X.createLinearGradient(gx, 0, gx - W * 0.9 * op, 0);
        floor.addColorStop(0, rgba(B.o500, 0.28 * op));
        floor.addColorStop(1, 'rgba(0,0,0,0)');
        X.fillStyle = floor;
        X.fillRect(gx - W * 0.9 * op, PY - 2, W * 0.9 * op, H - PY + 2);
        const wall = X.createLinearGradient(gx, 0, gx - W * 0.7 * op, 0);
        wall.addColorStop(0, rgba(B.o300, 0.1 * op));
        wall.addColorStop(1, 'rgba(0,0,0,0)');
        X.fillStyle = wall;
        X.fillRect(gx - W * 0.7 * op, ceil, W * 0.7 * op, PY - ceil);
        beam(frame, pad.x + 15 - cx, PY - Gt.h, PY, 10, AMB.b, 0.14 * op);
        soft(frame, pad.x + 15 - cx, PY, W * 0.08, Vb[10], 0.12 * op);
      }
      X.globalCompositeOperation = 'source-over';
    },
  };
  return level;
};
