import { BG, INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import {
  ART,
  type ArtPixel,
  clamp,
  type FrameStage,
  type GridPoint,
  lerp,
  type StageMark,
  type StageMoment,
} from '../stage';
import type { StoryFigures } from '../storyFigures';
import { campName } from './campFrame';
import { counted } from './frameCopy';
import { formatFigure } from './frameFigure';

export const MOST_TREES = 40;

const UNITS = [
  1,
  2,
  5,
  10,
  20,
  25,
  ...Array.from({ length: 8 }, (_, power) => [5, 10, 20].map((m) => m * 10 ** (power + 1))).flat(),
];

export const treeUnit = (merged: number): number =>
  UNITS.find((unit) => Math.ceil(merged / unit) <= MOST_TREES) ?? (UNITS.at(-1) as number);

export const treesFor = (merged: number): number => Math.max(1, Math.ceil(merged / treeUnit(merged)));

const INKS = {
  light: [124, 117, 155],
  mid: [94, 88, 120],
  shade: [71, 66, 94],
  trunk: [71, 66, 94],
  glow: [255, 201, 166],
} as const satisfies Record<string, Rgb>;

const PINE = ['..x..', '.xxx.', 'xxxxx', '.xxx.', 'xxxxx'] as const;

const TENT = [
  '......X..........',
  '.....XXX.........',
  '....XXXXX.....O..',
  '...XXXXXXX...OOO.',
  '..XXXX.XXXX..OLO.',
  '.XXXXX.XXXXX.OOO.',
  'XXXXXX.XXXXXX.O..',
] as const;

const TENT_DOOR = 6;
const GROUND = 1.6;
const LABELS = { name: -1.55, count: -0.75 } as const;
const LONGEST_NAME = 24;
const CHAR = 0.54;
const ROAD_CLEAR = 4.4;
const TOP = -10.4;
const SIDE = 10.4;
const SEED = 1337;
const SPACING = [1.5, 1.3, 1.1, 0.95, 0.8] as const;
const TRIES = 4000;
const TREE = { left: -2 * ART, right: 3 * ART, height: 6 * ART } as const;
const LANTERN = { x: 8.5, y: -2.5, reach: 5, alpha: 0.4, flicker: 0.25 } as const;
const CLIMB = { width: 2, ledge: 27, ahead: 0.26, margin: 0.15 } as const;
const RISE = Math.round((ROAD_LEVEL - GROUND) / ART);
const CLEARING = { y: -27, ry: 33, rim: 1.15, margin: 1.5, left: -45, right: 44, top: -75, bottom: -3 } as const;

const shortened = (name: string) => (name.length > LONGEST_NAME ? `${name.slice(0, LONGEST_NAME - 1)}…` : name);

const random = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const fromTent = ({ x, y }: GridPoint) => Math.hypot(x, (y - GROUND) * 1.2);

const clearing = (name: string) => {
  const half = Math.max(TENT[0].length * ART * 0.5, name.length * CHAR * 0.5) + 0.4;
  return { left: -half, right: half, top: LABELS.name - 0.7, bottom: GROUND + 0.3 };
};

const overlaps = (base: GridPoint, box: ReturnType<typeof clearing>) =>
  base.x + TREE.right > box.left &&
  base.x + TREE.left < box.right &&
  base.y > box.top &&
  base.y - TREE.height < box.bottom;

type Box = { left: number; right: number; top: number; bottom: number };

const CLIMB_BOXES: readonly Box[] = [
  { left: -ART, right: ART, top: GROUND, bottom: ROAD_LEVEL },
  { left: -ART, right: CLIMB.ledge * ART, top: GROUND, bottom: GROUND + CLIMB.width * ART },
  { left: (CLIMB.ledge - CLIMB.width) * ART, right: CLIMB.ledge * ART, top: GROUND, bottom: ROAD_LEVEL },
];

const onClimb = (base: GridPoint) =>
  CLIMB_BOXES.some(
    (box) =>
      base.x + TREE.right > box.left - CLIMB.margin &&
      base.x + TREE.left < box.right + CLIMB.margin &&
      base.y > box.top - CLIMB.margin &&
      base.y - TREE.height < box.bottom + CLIMB.margin,
  );

const reachFor = (count: number) => (count > 30 ? 9.5 : 7.5);

export const pinesAround = (count: number, name: string): GridPoint[] => {
  const box = clearing(name);
  const next = random(SEED);
  const placed: GridPoint[] = [];
  for (const spacing of SPACING) {
    for (let tries = 0; tries < TRIES && placed.length < count; tries++) {
      const base = {
        x: Math.round(lerp(-SIDE, SIDE - TREE.right, next()) / ART) * ART,
        y: Math.round(lerp(TOP + TREE.height, ROAD_CLEAR, next()) / ART) * ART,
      };
      if (fromTent(base) > reachFor(count) || overlaps(base, box) || onClimb(base)) continue;
      if (placed.some((tree) => Math.hypot(tree.x - base.x, (tree.y - base.y) * 1.3) < spacing)) continue;
      placed.push(base);
    }
    if (placed.length >= count) break;
  }
  return placed.sort((a, b) => fromTent(a) - fromTent(b));
};

const pine = (): ArtPixel[] => [
  ...PINE.flatMap((row, y) =>
    [...row].flatMap((char, x) => {
      if (char !== 'x') return [];
      const checked = y >= 2 && (x + y) % 2 === 0;
      const colour = x <= 2 ? (checked ? INKS.mid : INKS.light) : checked ? INKS.shade : INKS.mid;
      return [{ x: x - 2, y: y - 6, colour }];
    }),
  ),
  { x: 0, y: -1, colour: INKS.trunk },
];

const tent = (): ArtPixel[] =>
  TENT.flatMap((row, y) =>
    [...row].flatMap((char, x) => {
      if (char === '.') return [];
      return [{ x: x - TENT_DOOR, y: y - TENT.length, colour: char === 'L' ? INKS.glow : TANUKI_ORANGE }];
    }),
  );

const checked = (x: number, y: number) => (((x + y) % 2) + 2) % 2 === 0;

const clearingPixels = (count: number): ArtPixel[] => {
  const rx = (reachFor(count) + CLEARING.margin) / ART;
  const pixels: ArtPixel[] = [];
  for (let y = CLEARING.top; y <= CLEARING.bottom; y++) {
    for (let x = CLEARING.left; x <= CLEARING.right; x++) {
      const reach = (x / rx) ** 2 + ((y - CLEARING.y) / CLEARING.ry) ** 2;
      const edge = reach > 1 || y > CLEARING.bottom - 2;
      if (reach <= CLEARING.rim && (!edge || checked(x, y))) pixels.push({ x, y, colour: BG });
    }
  }
  return pixels;
};

const strip = (left: number, right: number, top: number, bottom: number, colour: Rgb): ArtPixel[] =>
  Array.from({ length: (right - left + 1) * (bottom - top + 1) }, (_, index) => ({
    x: left + (index % (right - left + 1)),
    y: top + Math.floor(index / (right - left + 1)),
    colour,
  }));

const litClimb = (shown: number): ArtPixel[] => {
  const from = Math.round(RISE * (1 - shown));
  return from >= RISE ? [] : strip(-1, 0, from, RISE - 1, TANUKI_ORANGE);
};

const AHEAD_CLIMB: ArtPixel[] = [
  ...strip(1, CLIMB.ledge - 1, 0, CLIMB.width - 1, INK),
  ...strip(CLIMB.ledge - CLIMB.width, CLIMB.ledge - 1, CLIMB.width, RISE - 1, INK),
];

const flicker = (time: number) => 1 - LANTERN.flicker * (0.5 + 0.5 * Math.sin(time * 5.3) * Math.sin(time * 2.1 + 1));

const camp =
  (name: string, changes: string, trees: readonly GridPoint[]) =>
  ({ arrive, action, time }: StageMoment): StageMark[] => [
    ...trees.flatMap((base, index): StageMark[] => {
      const shown = clamp((action * 1.4 - index / trees.length) / 0.4);
      if (shown <= 0) return [];
      return [{ kind: 'pixels', ...base, colour: INKS.light, alpha: shown, pixels: pine() }];
    }),
    { kind: 'pixels', x: 0, y: GROUND, colour: INK, alpha: arrive * CLIMB.ahead, pixels: AHEAD_CLIMB },
    { kind: 'pixels', x: 0, y: GROUND, colour: TANUKI_ORANGE, alpha: arrive, pixels: litClimb(action) },
    { kind: 'pixels', x: 0, y: GROUND, colour: TANUKI_ORANGE, alpha: arrive, pixels: tent() },
    {
      kind: 'glow',
      x: LANTERN.x * ART,
      y: GROUND + LANTERN.y * ART,
      reach: LANTERN.reach,
      colour: INKS.glow,
      alpha: arrive * LANTERN.alpha * flicker(time),
    },
    {
      kind: 'text',
      text: name,
      size: 'label',
      align: 'center',
      x: 0,
      y: LABELS.name,
      colour: TANUKI_ORANGE,
      alpha: arrive,
    },
    { kind: 'text', text: changes, size: 'label', align: 'center', x: 0, y: LABELS.count, colour: INK, alpha: arrive },
  ];

const ground = (count: number) => {
  const pixels = clearingPixels(count);
  return ({ arrive }: StageMoment): StageMark[] => [
    { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: BG, alpha: arrive, pixels },
  ];
};

const treeKey = (unit: number) => (unit === 1 ? 'One tree = one change' : `One tree = ${formatFigure(unit)} changes`);

export const campStage = ({ projectMerges }: Pick<StoryFigures, 'projectMerges' | 'totalMergedMRs'>): FrameStage => {
  const top = projectMerges[0];
  const base = {
    side: 'right' as const,
    road: ROAD_LEVEL,
    backdrop: 'forest' as const,
  };
  if (!top || top.merged <= 0) return { ...base, label: 'An empty clearing, no camp pitched yet' };
  const name = shortened(campName(top.name));
  return {
    ...base,
    label: `A tent in ${campName(top.name)}, ringed by trees for ${counted(top.merged, 'change')}`,
    key: { y: 8, lines: [treeKey(treeUnit(top.merged))] },
    scenery: ground(treesFor(top.merged)),
    marks: camp(name, counted(top.merged, 'change'), pinesAround(treesFor(top.merged), name)),
  };
};
