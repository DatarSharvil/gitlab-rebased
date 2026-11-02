import type { ArchetypeKey } from '../archetype';
import { INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { ART, type ArtPixel, clamp, type GridPoint, type StageMark, smooth } from '../stage';
import { hash2 } from '../stageLayouts';
import { EMBLEM, EMBLEMS, emblemCells } from './emblems';

const SCALE = 2;

const BUILD = { land: 0.1, stack: 0.85, overshoot: 1.04, fade: 0.07, jitter: 0.06, rise: 2 } as const;

const GHOST_ALPHA = 0.22;

const SPARK = { x: 28, reach: 10, glow: 0.45 } as const;

interface EmblemCell extends GridPoint {
  rank: number;
}

interface EmblemLayers {
  main: readonly EmblemCell[];
  ghost: readonly EmblemCell[];
}

const layersOf = (key: ArchetypeKey): EmblemLayers => {
  const main = emblemCells(EMBLEMS[key].main);
  const ghost = emblemCells(EMBLEMS[key].ghost);
  const ys = [...main, ...ghost].map(({ y }) => y);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const ranked = (cells: GridPoint[]) =>
    cells.map(({ x, y }) => ({
      x,
      y,
      rank: ((bottom - y) / (bottom - top)) * 0.94 + (hash2(x, y) - 0.5) * BUILD.jitter + 0.03,
    }));
  return { main: ranked(main), ghost: ranked(ghost) };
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

export const emblemMarks = (key: ArchetypeKey, { built }: EmblemMoment, alpha = 1): StageMark[] => {
  const height = stacked(built);
  const { main, ghost } = layers(key);
  const shown = (cell: EmblemCell) => clamp((height - cell.rank) / BUILD.fade);
  const risen = (cells: readonly EmblemCell[], colour: Rgb, most: number) =>
    cells.flatMap((cell) => {
      const k = shown(cell);
      return k > 0 ? block(cell, colour, k * most, Math.round((1 - k) * BUILD.rise)) : [];
    });
  const standing = main.filter((cell) => shown(cell) > 0);
  const marks: StageMark[] = [
    { kind: 'pixels', x: 0, y: 0, colour: INK, alpha, pixels: risen(ghost, INK, GHOST_ALPHA) },
    { kind: 'pixels', x: 0, y: 0, colour: INK, alpha, pixels: risen(main, INK, 1) },
  ];
  const spark = sparkOf(standing, Math.max(...main.map(({ y }) => y)), built);
  if (spark && spark.alpha > 0.01) {
    const centre = {
      x: (spark.at.x - EMBLEM.width / 2 + 0.5) * SCALE * ART,
      y: (spark.at.y - EMBLEM.height / 2 + 0.5) * SCALE * ART,
    };
    marks.push(
      { kind: 'glow', ...centre, colour: TANUKI_ORANGE, alpha: alpha * spark.alpha * SPARK.glow, reach: SPARK.reach },
      {
        kind: 'pixels',
        x: 0,
        y: 0,
        colour: TANUKI_ORANGE,
        alpha: alpha * spark.alpha,
        pixels: block(spark.at, TANUKI_ORANGE, 1),
      },
    );
  }
  return marks;
};
