import type { ArchetypeKey } from '../archetype';
import { INK, mix, type Rgb, TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE } from '../palette';
import { ART, type ArtPixel, clamp, type GridPoint, lerp, type StageMark, smooth } from '../stage';
import { hash2 } from '../stageLayouts';
import { EMBLEM, EMBLEMS, emblemCells } from './emblems';

const SCALE = 2;

const BUILD = { land: 0.1, stack: 0.85, overshoot: 1.04, fade: 0.07, jitter: 0.06, rise: 2 } as const;

const SWEEP = { from: -0.06, to: 1.14, done: 1.1, edge: 0.035, drift: 0.18 * 46, rate: 0.5 } as const;

const GHOST = { alpha: 0.22, foiled: 0.42 } as const;

const SPARK = { x: 28, reach: 10, glow: 0.45 } as const;

const FOIL_MARGIN = 1;

const INKS = {
  edge: [255, 196, 228],
  mark: [14, 14, 18],
  foiled: [42, 23, 68],
} as const satisfies Record<string, Rgb>;

type Stops = readonly (readonly [number, Rgb])[];

const HOLOGRAM: Stops = [
  [0, [238, 240, 248]],
  [0.2, TANUKI_PINK],
  [0.38, TANUKI_ORANGE],
  [0.52, [246, 242, 255]],
  [0.7, TANUKI_PURPLE],
  [0.86, TANUKI_PINK],
  [1, [238, 240, 248]],
];

const FOIL: Stops = [
  [0, TANUKI_ORANGE],
  [0.26, TANUKI_PINK],
  [0.5, [155, 125, 224]],
  [0.72, [238, 240, 248]],
  [1, [255, 127, 193]],
];

const along = (stops: Stops, at: number): Rgb => {
  const t = clamp(at);
  const after = stops.findIndex(([offset]) => offset >= t);
  if (after <= 0) return stops[0][1];
  const [[from, low], [to, high]] = [stops[after - 1], stops[after]];
  return mix(low, high, (t - from) / (to - from));
};

const diagonal = ({ x, y }: GridPoint) =>
  (x * EMBLEM.width + y * EMBLEM.height) / (EMBLEM.width ** 2 + EMBLEM.height ** 2);

interface EmblemCell extends GridPoint {
  rank: number;
  sweep: number;
}

interface EmblemLayers {
  foil: boolean;
  main: readonly EmblemCell[];
  ghost: readonly EmblemCell[];
  panel: readonly EmblemCell[];
}

const layersOf = (key: ArchetypeKey): EmblemLayers => {
  const { foil, main, ghost } = EMBLEMS[key];
  const [mainCells, ghostCells] = [emblemCells(main), emblemCells(ghost)];
  const ys = [...mainCells, ...ghostCells].map(({ y }) => y);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const ranked = (cells: GridPoint[]) =>
    cells.map((cell) => ({
      ...cell,
      rank: ((bottom - cell.y) / (bottom - top)) * 0.94 + (hash2(cell.x, cell.y) - 0.5) * BUILD.jitter + 0.03,
      sweep: diagonal(cell),
    }));
  const width = EMBLEM.width + 2 * FOIL_MARGIN;
  const panel = foil
    ? Array.from({ length: width * (EMBLEM.height + 2 * FOIL_MARGIN) }, (_, index) => ({
        x: (index % width) - FOIL_MARGIN,
        y: Math.floor(index / width) - FOIL_MARGIN,
      }))
    : [];
  return { foil, main: ranked(mainCells), ghost: ranked(ghostCells), panel: ranked(panel) };
};

const LAYERS = new Map<ArchetypeKey, EmblemLayers>();

const layers = (key: ArchetypeKey): EmblemLayers => {
  const found = LAYERS.get(key) ?? layersOf(key);
  LAYERS.set(key, found);
  return found;
};

const block = ({ x, y }: GridPoint, colour: Rgb, alpha: number, rise = 0): ArtPixel[] => {
  const left = (x - EMBLEM.width / 2) * SCALE;
  const top = (y - EMBLEM.height / 2) * SCALE + rise;
  return Array.from({ length: SCALE * SCALE }, (_, index) => ({
    x: left + (index % SCALE),
    y: top + Math.floor(index / SCALE),
    colour,
    alpha,
  }));
};

export interface EmblemMoment {
  built: number;
  swept?: number;
  time?: number;
}

const stacked = (built: number): number => clamp((built - BUILD.land) / BUILD.stack) * BUILD.overshoot;

const sparkOf = (cells: readonly EmblemCell[], height: number, built: number) => {
  if (built <= 0 || built >= BUILD.land + BUILD.stack) return undefined;
  if (built < BUILD.land) return { at: { x: SPARK.x, y: height }, alpha: smooth(built / BUILD.land) };
  const top = cells.reduce<EmblemCell | undefined>(
    (best, cell) =>
      !best || cell.y < best.y || (cell.y === best.y && Math.abs(cell.x - SPARK.x) < Math.abs(best.x - SPARK.x))
        ? cell
        : best,
    undefined,
  );
  return top && { at: top, alpha: 1 - smooth((stacked(built) - 0.9) / 0.1) };
};

const sparkMarks = (spark: ReturnType<typeof sparkOf>, alpha: number): StageMark[] => {
  if (!spark || spark.alpha <= 0.01) return [];
  const centre = {
    x: (spark.at.x - EMBLEM.width / 2 + 0.5) * SCALE * ART,
    y: (spark.at.y - EMBLEM.height / 2 + 0.5) * SCALE * ART,
  };
  const shown = alpha * spark.alpha;
  return [
    { kind: 'glow', ...centre, colour: TANUKI_ORANGE, alpha: shown * SPARK.glow, reach: SPARK.reach },
    { kind: 'pixels', x: 0, y: 0, colour: TANUKI_ORANGE, alpha: shown, pixels: block(spark.at, TANUKI_ORANGE, 1) },
  ];
};

export const emblemMarks = (
  key: ArchetypeKey,
  { built, swept = 0, time = 0 }: EmblemMoment,
  alpha = 1,
): StageMark[] => {
  const height = stacked(built);
  const { foil, main, ghost, panel } = layers(key);
  const front = swept > 0 ? lerp(SWEEP.from, SWEEP.to, smooth(swept)) : -1;
  const done = front >= SWEEP.done;
  const drift = (SWEEP.drift * Math.sin(time * SWEEP.rate) * EMBLEM.width) / (EMBLEM.width ** 2 + EMBLEM.height ** 2);
  const hologram = ({ sweep }: EmblemCell) => along(HOLOGRAM, sweep - drift);
  const passed = ({ sweep }: EmblemCell) => done || sweep < front;
  const markInk = (cell: EmblemCell): Rgb => {
    if (!done && Math.abs(cell.sweep - front) < SWEEP.edge) return INKS.edge;
    if (!passed(cell)) return INK;
    return foil ? INKS.mark : hologram(cell);
  };
  const shown = (cell: EmblemCell) => clamp((height - cell.rank) / BUILD.fade);
  const risen = (cells: readonly EmblemCell[], inkOf: (cell: EmblemCell) => readonly [Rgb, number]) =>
    cells.flatMap((cell) => {
      const k = shown(cell);
      if (k <= 0) return [];
      const [colour, most] = inkOf(cell);
      return block(cell, colour, k * most, Math.round((1 - k) * BUILD.rise));
    });
  const foiled = panel.filter(passed).flatMap((cell) => block(cell, along(FOIL, (cell.sweep - drift + 0.25) / 1.5), 1));
  return [
    { kind: 'pixels', x: 0, y: 0, colour: INK, alpha, pixels: foiled },
    {
      kind: 'pixels',
      x: 0,
      y: 0,
      colour: INK,
      alpha,
      pixels: risen(ghost, (cell) => (foil && passed(cell) ? [INKS.foiled, GHOST.foiled] : [INK, GHOST.alpha])),
    },
    { kind: 'pixels', x: 0, y: 0, colour: INK, alpha, pixels: risen(main, (cell) => [markInk(cell), 1]) },
    ...sparkMarks(
      sparkOf(
        main.filter((cell) => shown(cell) > 0),
        Math.max(...main.map(({ y }) => y)),
        built,
      ),
      alpha,
    ),
  ];
};
