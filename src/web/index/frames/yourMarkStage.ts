import { type ArchetypeFigures, archetype } from '../archetype';
import { imprint, monthMarks, RING_SCALE, SYMBOL_NAMES, shimmerStrength, shimmerWave } from '../imprint';
import { BG, mix, ORANGE, PINK, PURPLE, shimmer } from '../palette';
import {
  CELL,
  type CellTarget,
  cellKey,
  clamp,
  type FrameStage,
  type StageCells,
  type StageMark,
  smoother,
} from '../stage';
import { placeAll, radialSort } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

const KEY_Y = 14;
const STONE = { colour: mix(BG, PURPLE, 0.14), margin: 1.5, rise: 0.6, aspect: 15 / 14 } as const;

export const standingStone = (cells: readonly CellTarget[]): { x: number; y: number; size: number } | undefined => {
  if (!cells.length) return undefined;
  const xs = cells.map(({ x }) => x);
  const ys = cells.map(({ y }) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const width = Math.max(right - left, (bottom - top) / STONE.aspect) + STONE.margin;
  return { x: (left + right) / 2, y: (top + bottom) / 2 - STONE.rise, size: width / CELL };
};

export type YourMarkSources = ArchetypeFigures & Pick<StoryFigures, 'monthlyMerges' | 'monthlyReviews'>;

const gradient = (t: number) =>
  t < 0.5 ? mix(ORANGE, PINK, clamp(t / 0.5)) : mix(PINK, PURPLE, clamp((t - 0.5) / 0.5));

const monthsOf = ({ monthlyMerges, monthlyReviews }: YourMarkSources): string => {
  const marks = monthMarks(monthlyMerges, monthlyReviews);
  const tally = (mark: string) => marks.filter((kind) => kind === mark).length;
  const parts = [
    [tally('square'), 'mostly shipped'],
    [tally('x'), 'mostly reviewed'],
    [tally('dot'), 'quiet'],
  ] as const;
  return parts
    .filter(([count]) => count > 0)
    .map(([count, what], index) => (index === 0 ? `${counted(count, 'month')} ${what}` : `${count} ${what}`))
    .join(', ');
};

const labelOf = (cells: StageCells, sources: YourMarkSources, ringShown: boolean): string => {
  if (cells.count === 0) return 'No merge requests merged this year, so the stage holds only the lead block';
  const found = archetype(sources);
  const shape = found && `${found.title}’s ${SYMBOL_NAMES[found.key]}`;
  const drawn = !shape
    ? 'A ring of your twelve months'
    : ringShown
      ? `${shape} inside a ring of your twelve months`
      : shape;
  return `${drawn}, in ${counted(cells.count, 'square')}, ${cellKey(cells)}${ringShown ? `: ${monthsOf(sources)}` : ''}`;
};

const SHIMMER_FROM = 0.4;

export const yourMarkStage = (cells: StageCells, sources: YourMarkSources): FrameStage => {
  const drawn = radialSort(imprint({ ...sources, archetype: archetype(sources)?.key ?? null }, cells.count));
  const settled: CellTarget[] = drawn.map(({ x, y, ring, along }) => ({
    x,
    y,
    scale: ring ? RING_SCALE : 1,
    alpha: 1,
    colour: gradient(along),
  }));
  const settle = placeAll(settled);
  const top = settled.reduce((best, { y }, index) => (y < (settled[best]?.y ?? Infinity) ? index : best), 0);
  const ringShown = drawn.some(({ ring }) => ring);
  const stone = standingStone(settled);

  return {
    label: labelOf(cells, sources, ringShown),
    side: 'right',
    backdrop: 'cells',
    cells,
    scenery: ({ arrive }): StageMark[] =>
      stone ? [{ kind: 'sprite', sprite: 'slab', ...stone, colour: STONE.colour, alpha: smoother(arrive / 0.6) }] : [],
    place: (action, out) => {
      settle(action, out);
      const wave = shimmerWave((action - SHIMMER_FROM) / (1 - SHIMMER_FROM));
      drawn.forEach(({ along }, index) => {
        const strength = shimmerStrength(wave, along);
        const cell = out[index];
        if (!cell || !strength) return;
        cell.colour = shimmer(along, strength);
        cell.scale *= 1 + 0.3 * strength;
      });
    },
    lead: top,
    key: cells.count
      ? {
          y: KEY_Y,
          lines: [
            { text: cellKey(cells), swatch: { colour: PINK, shape: 'square' } },
            ...(ringShown
              ? [
                  { text: 'in the ring, a square is a month you mostly shipped,' },
                  { text: 'an x one you mostly reviewed, a dot a quiet one' },
                ]
              : []),
          ],
        }
      : undefined,
  };
};
