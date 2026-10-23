import type { RunCapabilities } from '~/shared/capabilities';
import { type ArchetypeFigures, readArchetype } from '../archetype';
import { imprint, monthMarks, SYMBOL_NAMES } from '../imprint';
import { mix, ORANGE, PINK, PURPLE, shimmer } from '../palette';
import { type CellTarget, cellKey, clamp, type FrameStage, type StageCells, smoother } from '../stage';
import { placeAll, radialSort } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

const RING_SCALE = 0.62;
const KEY_Y = 14;

export type YourMarkSources = ArchetypeFigures &
  Pick<StoryFigures, 'monthlyMerges' | 'monthlyReviews'> & { capabilities: Pick<RunCapabilities, 'diffStats'> };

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
  const found = readArchetype(sources);
  const shape = found && `${found.title}’s ${SYMBOL_NAMES[found.key]}`;
  const drawn = !shape
    ? 'A ring of your twelve months'
    : ringShown
      ? `${shape} inside a ring of your twelve months`
      : shape;
  return `${drawn}, in ${counted(cells.count, 'square')}, ${cellKey(cells)}${ringShown ? `: ${monthsOf(sources)}` : ''}`;
};

const SHIMMER_FROM = 0.4;
const SHIMMER_WIDTH = 0.07;

export const yourMarkStage = (cells: StageCells, sources: YourMarkSources): FrameStage => {
  const drawn = radialSort(imprint({ ...sources, archetype: readArchetype(sources)?.key ?? null }, cells.count));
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

  return {
    label: labelOf(cells, sources, ringShown),
    side: 'right',
    cells,
    place: (action, out) => {
      settle(action, out);
      const wave = -0.12 + 1.3 * smoother((action - SHIMMER_FROM) / (1 - SHIMMER_FROM));
      drawn.forEach(({ along }, index) => {
        const strength = Math.exp(-(((wave - along - 0.02) / SHIMMER_WIDTH) ** 2));
        const cell = out[index];
        if (!cell || strength <= 0.04) return;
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
