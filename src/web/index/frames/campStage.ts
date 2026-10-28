import { INK, type Rgb, TANUKI_ORANGE } from '../palette';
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
  light: [154, 149, 181],
  mid: [124, 117, 155],
  shade: [94, 88, 120],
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
const FADE = { near: 2.5, far: 9, dimmest: 0.4 } as const;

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
      const reach = count > 30 ? 9.5 : 7.5;
      if (fromTent(base) > reach || overlaps(base, box)) continue;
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

const brightness = (base: GridPoint) =>
  lerp(1, FADE.dimmest, clamp((fromTent(base) - FADE.near) / (FADE.far - FADE.near)));

const camp =
  (name: string, changes: string, trees: readonly GridPoint[]) =>
  ({ arrive, action }: StageMoment): StageMark[] => [
    ...trees.flatMap((base, index): StageMark[] => {
      const shown = clamp((action * 1.4 - index / trees.length) / 0.4);
      if (shown <= 0) return [];
      return [{ kind: 'pixels', ...base, colour: INKS.light, alpha: shown * brightness(base), pixels: pine() }];
    }),
    { kind: 'pixels', x: 0, y: GROUND, colour: TANUKI_ORANGE, alpha: arrive, pixels: tent() },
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
    marks: camp(name, counted(top.merged, 'change'), pinesAround(treesFor(top.merged), name)),
  };
};
