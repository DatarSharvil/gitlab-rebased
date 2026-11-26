// Designed in the repo (#597): the achievements level, a maker's workshop on Your class's interior.
import { rng } from '~/shared/seededRandom';
import { contributorLevelRarity, RARITIES, TOP_CONTRIBUTOR_LEVEL } from '../../../figures/achievements';
import type { AwardFrame } from '../../levelObjects';
import type { StoryLevel } from '../../storyLevels';
import { glowAt, mist, soft } from '../atmosphere';
import { type Declared, declared, glitch, type Level, landmark, type Play, sound, toast } from '../engine';
import { contextOf, ditherV } from '../kitDither';
import { AMB, B, eo, FAM, GRN, type Hex, mixc, NIGHT_V, rgba, Vb } from '../kitPalette';
import type { Frame } from '../level';
import { hazard, PLATE, padDraw, plating } from '../materials';
import { type G2, rect } from '../paint';
import { digits, duoDraw, glyph } from '../pixelType';
import { intBack, interior, washAll } from '../scenery';
import { RW } from '../view';
import { rarityPitch, reactorOf, WORKSHOP_SOUNDS } from '../workshopSound';

interface Dot {
  x: number;
  y: number;
}

export interface Loot {
  x: number;
  i: number;
  label: string;
  lines: string[];
  tone: Hex;
  rarity: number | null;
  cells: readonly boolean[];
  on: boolean;
  lit: number;
  flare: number;
  flow: number;
  route: Dot[];
  shades: string[];
}

interface Opening {
  x: number;
  w: number;
  i: number;
}

interface Core {
  x: number;
  charge: number;
  named: boolean;
}

export interface WorkshopLevel extends Level {
  loot: Loot[];
  windows: Opening[];
  core: Core | null;
  trunk: Dot;
  out: Dot[];
  bay: number;
  tier: number | null;
  held: number | null;
  ceil: number;
}

const DARK = '#07081e';
const GLASS = '#0b0c28';
const SKY = [B.ink, B.ultra, B.v900, B.v800, B.v600] as const;
const TONES: readonly Hex[] = ['#a8adc4', GRN.a, B.b300, B.v300, B.gold];
const NEUTRAL: Hex = '#8a8fb0';
const TOASTED_WHEN_FULL = 2;
const LEGENDARY = RARITIES.length - 1;
const FLARE = { fade: 1.2, reach: 0.1, glow: 0.3 } as const;

const toneOf = (rarity: number | null): Hex => (rarity === null ? NEUTRAL : (TONES[rarity] ?? B.gold));
const SPAWN_X = 60;
const BAY = { roomy: 96, tight: 72, most: 8 } as const;
const PAIR = 2;
const PLINTH = { w: 66, h: 24 } as const;
const CASE = { w: 34, h: 40 } as const;
const CASE_CAP = 16;
const WINDOW = { inset: 18, top: 18, h: 34 } as const;
const CORE = { w: 76, cap: 14, base: 24, glass: 40 } as const;
const LETTERS = 15;
const LANES = 6;
const FLOW = 640;
const PULSE = { every: 240, reach: 30, speed: 34 } as const;
const KIT = 13;

const hashOf = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);

const broad = (seed: number) => {
  const cells = glyph(seed);
  const filled = cells.filter(Boolean).length;
  const outer = cells.filter((on, i) => on && (i % 7 < 2 || i % 7 > 4)).length;
  const rows = new Set(cells.flatMap((on, i) => (on ? [Math.floor(i / 7)] : []))).size;
  return filled >= 18 && outer >= 8 && rows >= 5;
};

const seedOf = (text: string) => {
  const from = hashOf(text);
  for (let k = 0; k < 40; k++) if (broad(from + k * 101)) return from + k * 101;
  return from;
};

const labelOf = ({ name, awards, rarity }: AwardFrame) => {
  const counted = awards > 1 ? `${name} ${awards}x` : name;
  return rarity === null ? counted : `${counted} · ${RARITIES[rarity] ?? ''}`;
};

const engraved = (row: AwardFrame): string[] => {
  const words = row.name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .split(' ')
    .filter(Boolean);
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= LETTERS) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word.slice(0, LETTERS));
  }
  return row.awards > 1 ? [lines[0] ?? '', `${row.awards}X`] : lines.slice(0, 2);
};

const centred = (g: G2, text: string, x: number, y: number, col: string) =>
  digits(g, text, x - Math.floor((text.length * 4 - 1) / 2), y, 1, col);

const SHAPES = [
  '......###..###..###......',
  '..#...###.#####.###...#..',
  '..#....#...###..###.#####',
  '..#....#..#####..#....#..',
  '#.#.#.###.#####.###.#.#.#',
] as const;

const led = (g: G2, rarity: number | null, x: number, y: number, col: string) => {
  if (rarity === null) return;
  const shape = SHAPES[rarity] ?? SHAPES[0];
  for (let i = 0; i < shape.length; i++) if (shape[i] === '#') rect(g, x + (i % 5), y + Math.floor(i / 5), 1, 1, col);
};

const LEGEND = { x: 140, w: 76, row: 9 } as const;

const legend = (g: G2, PY: number, held: ReadonlySet<number>) => {
  const x0 = LEGEND.x - LEGEND.w / 2;
  const y0 = PY - 92;
  const h = RARITIES.length * LEGEND.row + 17;
  rect(g, x0 - 3, y0 - 3, LEGEND.w + 6, h + 6, Vb[2]);
  rect(g, x0 - 3, y0 - 3, LEGEND.w + 6, 1, Vb[5]);
  rect(g, x0, y0, LEGEND.w, h, DARK);
  rect(g, x0, y0, LEGEND.w, 1, Vb[3]);
  digits(g, 'RARITY', x0 + 4, y0 + 4, 1, Vb[5]);
  rect(g, x0 + 3, y0 + 11, LEGEND.w - 6, 1, Vb[2]);
  RARITIES.forEach((name, rarity) => {
    const y = y0 + 15 + (RARITIES.length - 1 - rarity) * LEGEND.row;
    const tone = held.has(rarity) ? toneOf(rarity) : Vb[3];
    led(g, rarity, x0 + 5, y, tone);
    digits(g, name.toUpperCase(), x0 + 15, y, 1, tone);
  });
};

const GLYPH = 7;

const EMBLEMS: Record<string, readonly string[]> = {
  'Notable Contributor': ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
  'Hackathon First Place': [
    '#######',
    '###.###',
    '##..###',
    '###.###',
    '###.###',
    '##...##',
    '.#####.',
    '...#...',
    '.#####.',
  ],
  'Hackathon Second Place': [
    '#######',
    '##..###',
    '####.##',
    '###.###',
    '##.####',
    '##...##',
    '.#####.',
    '...#...',
    '.#####.',
  ],
  'Hackathon Third Place': [
    '#######',
    '##..###',
    '####.##',
    '###.###',
    '####.##',
    '##..###',
    '.#####.',
    '...#...',
    '.#####.',
  ],
};

const emblemOf = ({ name, rarity }: AwardFrame): readonly boolean[] => {
  const drawn = rarity === null ? undefined : EMBLEMS[name];
  return drawn ? [...drawn.join('')].map((cell) => cell === '#') : glyph(seedOf(name));
};

const emblem = (g: G2, cells: readonly boolean[], x: number, y: number, s: number, col: string) => {
  const top = y - Math.round(((cells.length / GLYPH - GLYPH) * s) / 2);
  for (let i = 0; i < cells.length; i++)
    if (cells[i]) rect(g, x + (i % GLYPH) * s, top + Math.floor(i / GLYPH) * s, s, s, col);
};

const nameplate = (g: G2, f: Loot, PY: number, col: string) => {
  const y = PY - PLINTH.h + 5 + (f.lines.length > 1 ? 0 : 3);
  f.lines.forEach((line, i) => {
    centred(g, line, f.x, y + i * 7, col);
  });
};

const trace = (points: readonly Dot[]): Dot[] => {
  const dots: Dot[] = [];
  for (let k = 1; k < points.length; k++) {
    const from = points[k - 1];
    const to = points[k];
    if (!from || !to) continue;
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    for (let n = 0; n < steps; n++)
      dots.push({ x: from.x + Math.sign(to.x - from.x) * n, y: from.y + Math.sign(to.y - from.y) * n });
  }
  const last = points[points.length - 1];
  if (last) dots.push(last);
  return dots;
};

const routeOf = (
  i: number,
  x0: number,
  top: number,
  laneY: (lane: number) => number,
  trunk: Dot,
  tail: readonly Dot[],
): Dot[] => {
  const r = rng(500 + i * 7);
  let lane = (i * 2 + 1) % LANES;
  let x = x0;
  let y = laneY(lane);
  const points: Dot[] = [
    { x, y: top },
    { x, y: y + (top > y ? 6 : -6) },
    { x: x + 6, y },
  ];
  x += 6;
  const merge = trunk.x - 44 - (i % 4) * 7;
  for (;;) {
    const next = x + 34 + Math.floor(r() * 80);
    const to = (lane + 1 + Math.floor(r() * (LANES - 1))) % LANES;
    const dy = Math.abs(laneY(to) - y);
    if (next + dy > merge - 12) break;
    points.push({ x: next, y }, { x: next + dy, y: laneY(to) });
    x = next + dy;
    y = laneY(to);
    lane = to;
  }
  const dy = Math.abs(trunk.y - y);
  points.push({ x: Math.max(x, merge), y }, { x: Math.max(x, merge) + dy, y: trunk.y }, trunk, ...tail);
  return trace(points);
};

const fiber = (
  g: G2,
  route: readonly Dot[],
  upTo: number,
  from: number,
  to: number,
  shades: readonly string[],
  wave = 0,
  halo?: string,
) => {
  const end = Math.min(route.length, Math.floor(upTo));
  if (halo)
    for (let n = 0; n < end; n += 3) {
      const dot = route[n];
      if (dot && dot.x >= from && dot.x <= to) rect(g, dot.x - 2, dot.y - 2, 6, 6, halo);
    }
  const top = shades.length - 1;
  for (let n = 0; n < end; n++) {
    const dot = route[n];
    if (!dot || dot.x < from || dot.x > to) continue;
    const m = (((n - wave) % PULSE.every) + PULSE.every) % PULSE.every;
    const near = Math.min(m, PULSE.every - m);
    const shade = near < PULSE.reach ? Math.round((1 - near / PULSE.reach) * top) : 0;
    rect(g, dot.x, dot.y, 2, 2, shades[shade] ?? shades[0] ?? Vb[1]);
  }
};

const READOUTS = ['FIBER', 'CORE', 'AWARD', 'RARE', 'EPIC', 'LIVE', 'FLOW', 'RING'] as const;

const panel = (g: G2, x: number, y: number, seed: number) => {
  const r = rng(seed);
  const tints = [Vb[5], Vb[6], Vb[8]] as const;
  rect(g, x - 30, y - 2, 60, 40, Vb[2]);
  rect(g, x - 30, y - 2, 60, 1, Vb[5]);
  rect(g, x - 27, y + 1, 54, 28, DARK);
  rect(g, x - 27, y + 1, 54, 1, Vb[3]);
  for (let row = 0; row < 3; row++) {
    const word = READOUTS[Math.floor(r() * READOUTS.length)] ?? 'CORE';
    const tint = tints[Math.floor(r() * tints.length)] ?? Vb[6];
    const end = duoDraw(g, word, x - 24, y + 4 + row * 9, 6, mixc(DARK, tint, 0.75));
    rect(g, Math.min(x + 20, Math.round(end) + 3), y + 5 + row * 9, 3 + Math.floor(r() * 8), 4, mixc(DARK, tint, 0.35));
  }
  for (let k = 0; k < 5; k++) rect(g, x - 26 + k * 6, y + 32, 4, 3, k < 2 + Math.floor(r() * 3) ? Vb[6] : Vb[1]);
  rect(g, x + 20, y + 32, 3, 3, Vb[8]);
  rect(g, x + 25, y + 32, 3, 3, Vb[1]);
};

const VENT = (g: G2, x: number, y: number) => {
  rect(g, x, y, 22, 10, Vb[1]);
  rect(g, x, y, 22, 1, Vb[4]);
  for (let k = 0; k < 3; k++) rect(g, x + 2, y + 3 + k * 2, 18, 1, Vb[0]);
};

const BOX = (g: G2, x: number, y: number) => {
  rect(g, x, y, 12, 12, Vb[2]);
  rect(g, x, y, 12, 1, Vb[4]);
  rect(g, x + 2, y + 2, 8, 2, Vb[0]);
  rect(g, x + 3, y + 7, 2, 2, AMB.a);
  rect(g, x + 7, y + 7, 2, 2, GRN.a);
};

const ringY = (PY: number, ceil: number, k: number) => {
  const bottom = PY - CORE.base;
  const top = ceil + 70 + CORE.cap;
  return Math.round(bottom - 8 - (k * (bottom - top - 14)) / (TOP_CONTRIBUTOR_LEVEL - 1));
};

/** How much of the reactors' hum runs before any of them is lit. */
const IDLE = 0.2;

export const workshop = (
  story: Pick<StoryLevel, 'id' | 'name' | 'objects' | 'copy' | 'place'>,
): Declared<WorkshopLevel> => {
  const rows = story.objects?.frames ?? [];
  const tier = story.place?.workshop?.tier ?? null;
  const total = story.copy.counter?.total ?? rows.length;
  const full = rows.length > BAY.most;
  const held = new Set(rows.flatMap(({ rarity }) => (rarity === null ? [] : [rarity])));
  const carried = tier === null ? (story.place?.workshop?.held ?? null) : null;
  const standing = tier === null ? null : contributorLevelRarity(tier);
  if (standing !== null) held.add(standing);
  if (carried !== null) held.add(contributorLevelRarity(carried));
  const shown = tier ?? carried;
  const charge = toneOf(shown === null ? null : contributorLevelRarity(shown));
  const bright = mixc(charge, '#ffffff', 0.4);
  const outShades = [0, 1, 2, 3, 4].map((k) => mixc(charge, '#ffffff', (k / 4) * 0.7));
  const level: WorkshopLevel = declared({
    id: story.id,
    kitId: KIT,
    name: story.name,
    moteN: 0.6,
    ambient: WORKSHOP_SOUNDS.ambient,
    layer: WORKSHOP_SOUNDS.hum,
    layerShare: IDLE,
    loot: [],
    windows: [],
    core: null,
    trunk: { x: 0, y: 0 },
    out: [],
    bay: BAY.roomy,
    tier,
    held: carried,
    ceil: 0,
    counted: 0,
    layout(H) {
      const PY = Math.round(H * 0.72);
      const ceil = Math.round(H * 0.1);
      const first = 204;
      const bay = full ? BAY.tight : BAY.roomy;
      const end = first + rows.length * bay;
      level.bay = bay;
      const coreX = end + 24 + CORE.w / 2;
      const LW = Math.max(Math.round(RW * 1.6), coreX + 66 + 102);
      const pad = { x: LW - 60 - 42, w: 30, y: PY };
      const under = PY + 26;
      const trunk = tier === null ? { x: pad.x - 5, y: under } : { x: coreX - 30, y: under };
      const tail = tier === null ? [{ x: pad.x + 15, y: PY + 6 }] : [{ x: coreX - 10, y: PY + 6 }];
      const laneY = (lane: number) => PY + 12 + lane * 6;
      level.out =
        tier === null
          ? []
          : trace([
              { x: coreX + 10, y: PY + 6 },
              { x: coreX + 30, y: under },
              { x: pad.x - 5, y: under },
              { x: pad.x + 15, y: PY + 6 },
            ]);
      level.ceil = ceil;
      level.trunk = trunk;
      level.windows = [];
      level.loot = rows.map((row, i) => {
        if (i % PAIR === 0) {
          const bays = Math.min(PAIR, rows.length - i);
          level.windows.push({
            x: first + i * bay + WINDOW.inset,
            w: bays * bay - WINDOW.inset * 2,
            i: level.windows.length,
          });
        }
        const x = first + i * bay + bay / 2;
        const route = routeOf(i, x, PY + 4, laneY, trunk, tail);
        const tone = toneOf(row.rarity);
        const base = mixc(Vb[4], tone, 0.85);
        return {
          x,
          i,
          label: labelOf(row),
          lines: engraved(row),
          tone,
          rarity: row.rarity,
          cells: emblemOf(row),
          on: false,
          lit: 0,
          flare: 0,
          flow: 0,
          route,
          shades: [0, 1, 2, 3, 4].map((k) => mixc(base, mixc(tone, '#ffffff', 0.7), k / 4)),
        };
      });
      level.core = shown === null ? null : { x: coreX, charge: carried ?? 0, named: carried !== null };
      level.counted = 0;
      return {
        LW,
        LH: H,
        HOR: 0,
        PY,
        spawn: { x: SPAWN_X, y: PY },
        pad,
        padRun: { x0: coreX - 60, x1: pad.x, y: PY },
        plats: [{ x: 30, w: LW - 90, y: PY, g: true }],
        collectible: null,
        emit: [{ x: pad.x + 15, y: PY - 6, r: 12, rate: 1.1, c: Vb[10] }],
      };
    },
    build(canvasOf, { H }) {
      const { LW, PY, pad } = level.geometry;
      const ceil = level.ceil;
      const mid = canvasOf(LW, H);
      const g = contextOf(mid);
      const lit = interior(canvasOf, { kitId: KIT, LW, PY, H }, g, 401, NIGHT_V, ceil, true, {
        bare: true,
        band: (wall, y, h) =>
          plating(wall, 0, y, LW, h, 404, {
            ...PLATE,
            base: mixc(Vb[1], Vb[2], 0.5),
            lite: Vb[2],
            moss: null,
            rust: null,
          }),
      });

      const wy = ceil + WINDOW.top;
      const sky = FAM[KIT]?.sky ?? SKY;
      for (const w of level.windows) {
        rect(g, w.x - 4, wy - 2, w.w + 8, WINDOW.h + 4, Vb[1]);
        g.drawImage(ditherV(canvasOf, w.w, WINDOW.h, sky, 6, 2), w.x, wy);
        for (let x = w.x + 30; x < w.x + w.w; x += 60) rect(g, x, wy, 3, WINDOW.h, Vb[1]);
        rect(g, w.x - 4, wy + WINDOW.h, w.w + 8, 2, Vb[0]);
      }

      const from = (level.loot[0]?.x ?? level.core?.x ?? pad.x) - 24;
      rect(g, from, PY + 7, pad.x + pad.w + 10 - from, 44, mixc(Vb[0], Vb[1], 0.45));
      rect(g, from, PY + 7, pad.x + pad.w + 10 - from, 1, Vb[3]);
      rect(g, from, PY + 50, pad.x + pad.w + 10 - from, 1, Vb[2]);
      for (let x = from; x < pad.x + pad.w + 10; x += 48) rect(g, x, PY + 7, 2, 44, Vb[2]);
      for (const f of level.loot) fiber(g, f.route, f.route.length, 0, LW, [Vb[2]]);
      fiber(g, level.out, level.out.length, 0, LW, [Vb[2]]);

      const scatter = rng(431);
      const rail = ceil + 60;
      rect(g, 0, rail, LW, 3, Vb[1]);
      rect(g, 0, rail, LW, 1, Vb[3]);
      for (let x = 30; x < LW; ) {
        const run = 60 + Math.floor(scatter() * 140);
        if (scatter() < 0.6) rect(g, x, rail + 5, run, 2, Vb[1]);
        rect(g, x, rail - 2, 3, 9, Vb[2]);
        x += run + 20 + Math.floor(scatter() * 60);
      }
      const span = (level.loot[level.loot.length - 1]?.x ?? 0) + level.bay;
      for (let x = 70 + Math.floor(scatter() * 40); x < span; x += 46 + Math.floor(scatter() * 110)) {
        const y = rail + 8 + Math.floor(scatter() * 14);
        if (scatter() < 0.5) VENT(g, x, y);
        else {
          BOX(g, x, y);
          rect(g, x + 5, rail + 3, 2, y - rail - 3, Vb[1]);
        }
      }
      if (held.size > 0) legend(g, PY, held);
      level.loot.slice(0, -1).forEach((f, j) => {
        const dx = Math.round((scatter() - 0.5) * 14);
        const dy = Math.round(scatter() * 14);
        if (j % 3 === 1) panel(g, f.x + level.bay / 2 + dx, PY - 124 + Math.round(dy / 2), 430 + j);
      });

      for (const f of level.loot) {
        const px = f.x - PLINTH.w / 2;
        const py = PY - PLINTH.h;
        const top = py - CASE.h;
        plating(g, px, py, PLINTH.w, PLINTH.h, 450 + f.i, PLATE);
        rect(g, px, py, PLINTH.w, 1, Vb[6]);
        rect(g, px + 2, py + 3, PLINTH.w - 4, PLINTH.h - 9, DARK);
        rect(g, px + 2, py + 3, PLINTH.w - 4, 1, Vb[3]);
        hazard(g, px - 2, PY - 3, PLINTH.w + 4, 3, B.gold, Vb[1]);
        nameplate(g, f, PY, Vb[4]);
        rect(g, f.x - CASE.w / 2 - 2, py - 3, CASE.w + 4, 3, Vb[3]);
        rect(g, f.x - CASE.w / 2 - 2, py - 3, CASE.w + 4, 1, Vb[6]);
        rect(g, f.x - CASE.w / 2, top, CASE.w, CASE.h - 3, GLASS);
        rect(g, f.x - CASE.w / 2 - 4, top - 2, 4, CASE.h + 1, Vb[2]);
        rect(g, f.x + CASE.w / 2, top - 2, 4, CASE.h + 1, Vb[2]);
        rect(g, f.x - CASE.w / 2 - 4, top - 2, 1, CASE.h + 1, Vb[4]);
        rect(g, f.x - CASE.w / 2 - 3, top - 11, CASE.w + 6, 11, Vb[3]);
        rect(g, f.x - CASE.w / 2 - 3, top - 11, CASE.w + 6, 1, Vb[6]);
        rect(g, f.x - CASE.w / 2 - 1, top - 9, CASE.w + 2, 7, DARK);
        led(g, f.rarity, f.x - 2, top - 8, Vb[4]);
        rect(g, f.x - CASE.w / 2, top, 1, CASE.h - 3, Vb[4]);
        rect(g, f.x + CASE.w / 2 - 1, top, 1, CASE.h - 3, Vb[2]);
        emblem(g, f.cells, f.x - 10, top + 8, 3, Vb[2]);
      }

      const core = level.core;
      if (core) {
        const x0 = core.x - CORE.w / 2;
        const y0 = ceil + 70;
        const bottom = PY - CORE.base;
        rect(g, core.x - 4, ceil + 2, 8, y0 - ceil - 2, Vb[2]);
        rect(g, core.x - 4, ceil + 2, 1, y0 - ceil - 2, Vb[4]);
        rect(g, x0 + 3, y0 + CORE.cap, 7, bottom - y0 - CORE.cap, Vb[2]);
        rect(g, x0 + 3, y0 + CORE.cap, 1, bottom - y0 - CORE.cap, Vb[4]);
        rect(g, x0 + CORE.w - 10, y0 + CORE.cap, 7, bottom - y0 - CORE.cap, Vb[2]);
        rect(g, x0 + CORE.w - 4, y0 + CORE.cap, 1, bottom - y0 - CORE.cap, Vb[0]);
        rect(g, core.x - CORE.glass / 2, y0 + CORE.cap, CORE.glass, bottom - y0 - CORE.cap, GLASS);
        rect(g, core.x - CORE.glass / 2, y0 + CORE.cap, 1, bottom - y0 - CORE.cap, Vb[4]);
        rect(g, core.x + CORE.glass / 2 - 1, y0 + CORE.cap, 1, bottom - y0 - CORE.cap, Vb[2]);
        rect(g, core.x - CORE.glass / 2 + 4, y0 + CORE.cap + 4, 1, bottom - y0 - CORE.cap - 8, Vb[1]);
        for (let k = 0; k < TOP_CONTRIBUTOR_LEVEL; k++) {
          const y = ringY(PY, ceil, k);
          rect(g, core.x - 26, y - 2, 52, 5, Vb[3]);
          rect(g, core.x - 26, y - 2, 52, 1, Vb[5]);
          rect(g, core.x - 30, y - 4, 7, 9, Vb[2]);
          rect(g, core.x + 23, y - 4, 7, 9, Vb[2]);
          rect(g, core.x - 30, y - 4, 7, 1, Vb[5]);
          rect(g, core.x + 23, y - 4, 7, 1, Vb[5]);
          digits(g, String(k + 1), core.x + 25, y - 2, 1, Vb[4]);
        }
        plating(g, x0, y0, CORE.w, CORE.cap, 491, PLATE);
        rect(g, x0, y0, CORE.w, 1, Vb[7]);
        for (let x = x0 + 12; x < x0 + CORE.w - 10; x += 8) rect(g, x, y0 + 5, 4, 4, Vb[0]);
        plating(g, x0 - 2, bottom, CORE.w + 4, CORE.base, 492, PLATE);
        rect(g, x0 - 2, bottom, CORE.w + 4, 1, Vb[7]);
        rect(g, x0 + 5, bottom + 4, CORE.w - 10, 14, DARK);
        rect(g, x0 + 5, bottom + 4, CORE.w - 10, 1, Vb[3]);
        centred(g, 'CONTRIBUTOR', core.x, bottom + 9, Vb[3]);
        hazard(g, x0 - 4, PY - 3, CORE.w + 8, 3, B.gold, Vb[1]);
      }

      padDraw(g, pad.x, PY, pad.w);
      const built = { mid, ...lit };
      washAll(built);
      return built;
    },
    step(dt, play: Play) {
      const ch = play.runner;
      const { PY } = level.geometry;
      let lit = 0;
      let fed = 0;
      for (const f of level.loot) {
        if (!f.on && ch.x > f.x - 20) {
          f.on = true;
          const legendary = f.rarity === LEGENDARY;
          if (legendary) f.flare = 1;
          glitch(play, legendary ? 3 : 1);
          if (!full || (f.rarity ?? -1) >= TOASTED_WHEN_FULL)
            landmark(play, {
              id: `frame-${f.i}`,
              text: f.label,
              x: f.x,
              y: PY,
              top: PY - PLINTH.h - CASE.h - CASE_CAP,
              reach: PLINTH.w / 2,
            });
          sound(play, reactorOf(f.rarity, RARITIES.length), rarityPitch(f.rarity));
        }
        f.flare = Math.max(0, f.flare - dt * FLARE.fade);
        if (f.on) {
          f.lit = Math.min(1, f.lit + dt * 1.6);
          f.flow = Math.min(f.route.length, f.flow + dt * FLOW);
          lit++;
          if (f.flow >= f.route.length) fed++;
        }
      }
      const core = level.core;
      if (core && tier !== null && fed >= level.loot.length && core.charge < tier) {
        if (core.charge === 0) sound(play, WORKSHOP_SOUNDS.charging);
        const was = Math.floor(core.charge);
        core.charge = Math.min(tier, core.charge + dt * 2.4);
        const now = Math.floor(core.charge);
        if (now > was && now < tier) sound(play, WORKSHOP_SOUNDS.charge, rarityPitch(now - 1));
        if (core.charge >= tier && !core.named) {
          core.named = true;
          glitch(play, standing === LEGENDARY ? 5 : 3);
          toast(play, `Level ${tier} Contributor · ${RARITIES[standing ?? 0] ?? ''}`);
          sound(play, WORKSHOP_SOUNDS.named);
        }
      }
      level.layerShare = IDLE + (1 - IDLE) * (lit / Math.max(1, level.loot.length));
      if (level.done) return;
      level.counted = Math.min(total, lit);
      if (lit >= level.loot.length && fed >= lit && (tier === null || core?.named)) {
        level.done = true;
        glitch(play, 2);
      }
    },
    back(frame) {
      intBack(frame);
    },
    live(g: G2, { T, W, cx }: Frame<Play>) {
      const { PY } = level.geometry;
      const ceil = level.ceil;
      for (const f of level.loot) {
        if (!f.on) continue;
        fiber(g, f.route, f.flow, cx - 4, cx + W + 4, f.shades, T * PULSE.speed + f.i * 53, rgba(f.tone, 0.1));
      }
      const core = level.core;
      if (core && shown !== null) {
        const x0 = core.x - CORE.w / 2;
        const bottom = PY - CORE.base;
        const k = core.charge / shown;
        if (core.charge > 0) {
          const first = ringY(PY, ceil, 0);
          const spacing = first - ringY(PY, ceil, 1);
          const top =
            bottom - 1 + (first - bottom + 1) * Math.min(1, core.charge) - Math.max(0, core.charge - 1) * spacing;
          for (let y = Math.round(top); y < bottom - 1; y++) {
            const w = 5 + 2.5 * Math.sin(T * 5 + y * 0.45) + 1.5 * Math.sin(T * 8 - y * 0.8);
            rect(g, core.x - w - 3, y, w * 2 + 6, 1, rgba(B.v300, 0.3));
            rect(g, core.x - w, y, w * 2, 1, charge);
            rect(g, core.x - w / 2, y, w, 1, mixc(charge, '#ffffff', 0.8));
          }
          if (core.named) {
            const r = rng(Math.floor(T * 9));
            for (let a = 0; a < 2; a++) {
              const side = r() < 0.5 ? -1 : 1;
              let ay = top + r() * (bottom - top - 4);
              for (let n = 0; n < 4; n++) {
                ay += (r() - 0.5) * 6;
                rect(g, core.x + side * (7 + n * 3), Math.round(ay), 3, 1, n % 2 ? B.v200 : '#ffffff');
              }
            }
          }
        }
        for (let ring = 0; ring < Math.min(shown, TOP_CONTRIBUTOR_LEVEL); ring++) {
          const fill = Math.min(1, Math.max(0, core.charge - ring));
          if (fill <= 0) continue;
          const y = ringY(PY, ceil, ring);
          rect(g, core.x - 26, y - 2, 52, 2, mixc(Vb[5], bright, fill));
          rect(g, core.x - 26, y, 52, 3, mixc(Vb[3], charge, fill));
          rect(g, core.x - 30, y - 4, 7, 9, mixc(Vb[2], charge, fill * 0.8));
          rect(g, core.x + 23, y - 4, 7, 9, mixc(Vb[2], charge, fill * 0.8));
          digits(g, String(ring + 1), core.x + 25, y - 2, 1, mixc(Vb[4], DARK, fill));
        }
        if (core.named) {
          rect(g, x0 + 5, bottom + 5, CORE.w - 10, 13, DARK);
          digits(g, `LEVEL ${shown}`, core.x - 27, bottom + 6, 2, bright);
        } else if (core.charge > 0) {
          rect(g, x0 + 5, bottom + 5, CORE.w - 10, 13, DARK);
          centred(g, 'CHARGING', core.x, bottom + 9, AMB.a);
        }
        if (k > 0)
          fiber(g, level.out, k * level.out.length, cx - 4, cx + W + 4, outShades, T * PULSE.speed, rgba(charge, 0.1));
      }
      for (const f of level.loot) {
        const t = eo(f.lit);
        if (t <= 0) continue;
        const top = PY - PLINTH.h - CASE.h;
        const bob = Math.round(Math.sin(T * 2 + f.i) * 1.5);
        const plasma = mixc(GLASS, f.tone, 0.55 * t);
        rect(g, f.x - CASE.w / 2 + 1, top, CASE.w - 2, CASE.h - 3, mixc(GLASS, f.tone, 0.16 * t));
        for (let y = top + 1; y < top + CASE.h - 4; y++) {
          const w = 2.5 + 1.2 * Math.sin(T * 5 + y * 0.6 + f.i) + 0.8 * Math.sin(T * 8 - y * 0.9);
          rect(g, f.x - w - 2, y, w * 2 + 4, 1, mixc(GLASS, f.tone, 0.3 * t));
          rect(g, f.x - w, y, w * 2, 1, plasma);
        }
        emblem(g, f.cells, f.x - 10, top + 8 + bob, 3, mixc(Vb[2], mixc(f.tone, '#ffffff', 0.7), t));
        rect(g, f.x - CASE.w / 2 - 3, top - 11, CASE.w + 6, 1, mixc(Vb[6], f.tone, t));
        rect(g, f.x - CASE.w / 2 - 2, PY - PLINTH.h - 3, CASE.w + 4, 1, mixc(Vb[6], f.tone, t));
        nameplate(g, f, PY, mixc(Vb[4], f.tone, t));
        led(g, f.rarity, f.x - 2, top - 8, mixc(Vb[4], f.tone, t));
      }
    },
    glow(frame) {
      const { W, cx, T } = frame;
      const { PY, pad } = level.geometry;
      for (const f of level.loot) {
        const t = eo(f.lit);
        if (t <= 0) continue;
        const reach = 0.06 + FLARE.reach * f.flare;
        glowAt(
          frame,
          f.x - cx,
          PY - PLINTH.h - CASE.h / 2,
          Math.round(W * reach),
          f.tone,
          0.34 * t + FLARE.glow * f.flare,
        );
      }
      const core = level.core;
      if (core && shown !== null && core.charge > 0) {
        const k = core.charge / shown;
        const beat = core.named ? 0.07 * Math.sin(T * 2.4) : 0;
        const mid = PY - CORE.base - 30 - core.charge * 6;
        glowAt(frame, core.x - cx, mid, Math.round(W * (0.07 + 0.08 * k)), charge, 0.32 + 0.2 * k + beat);
        if (core.named) glowAt(frame, core.x - cx, mid, Math.round(W * 0.2), B.v300, 0.14 + beat);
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
      mist(frame, cx, PY - H * 0.25, H * 0.12, '#3a2a48', 0.1, 1.5, 480, 0.3);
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
