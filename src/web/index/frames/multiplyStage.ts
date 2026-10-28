import { COOL, INK, MUTED_INK, mix, PEACH } from '../palette';
import {
  CELL,
  type CellTarget,
  cellKey,
  clamp,
  type FrameStage,
  lerp,
  type StageCells,
  type StageMark,
  smoother,
} from '../stage';
import { discLayout } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';
import { formatFigure } from './frameFigure';

type Multiplied = Pick<StoryFigures, 'totalMergedMRs' | 'monthlyMerges'>;

const SPLITS_BY = 0.75;
const SPLIT = 0.25;
const SCALE_Y = 10.4;
const SCALE_CLEARS = 2;
const KEY_GAP = 2;
const SCALE_WIDTH = 18;

const splitsAt = (merges: number, total: number): number =>
  total < 1 ? 0 : (SPLITS_BY * Math.log(merges + 1)) / Math.log(total + 1);

export const multipliedAt = (action: number, total: number): number =>
  total < 1 ? 0 : Math.min(Math.max(Math.round(Math.exp((action / SPLITS_BY) * Math.log(total + 1)) - 1), 1), total);

const doublings = (total: number): number[] => {
  const steps: number[] = [];
  for (let step = 1; step < total; step *= 2) steps.push(step);
  return total >= 1 ? [...steps, total] : steps;
};

const monthOfCell = (index: number, { perCell }: StageCells, monthlyMerges: readonly number[]): number => {
  const nth = index * perCell;
  let before = 0;
  for (const [month, count] of monthlyMerges.entries()) {
    before += count;
    if (nth < before) return month;
  }
  return monthlyMerges.length - 1;
};

const scaleMarks = (total: number, cells: StageCells, scaleY: number, action: number): StageMark[] => {
  const steps = doublings(total);
  const marks: StageMark[] = [];
  for (const [index, step] of steps.entries()) {
    if (index === 0) continue;
    const pulse = (action - splitsAt(step, total)) / 0.1;
    if (pulse <= 0 || pulse >= 1) continue;
    const half = (Math.sqrt(Math.ceil(step / cells.perCell) / Math.PI) + 1) * (1 + 0.45 * pulse);
    marks.push({ kind: 'outline', x: 0, y: 0, size: (half * 2) / CELL, colour: INK, alpha: (1 - pulse) * 0.55 });
  }
  const alpha = smoother((action - 0.04) / 0.25);
  if (alpha < 0.02) return marks;
  const at = (index: number) => (steps.length > 1 ? -SCALE_WIDTH / 2 + (index * SCALE_WIDTH) / (steps.length - 1) : 0);
  const reached = multipliedAt(action, total);
  const current = steps.findLastIndex((step) => step <= reached);
  const ticks = steps.map((step, index): StageMark => {
    const on = index <= current;
    return {
      kind: 'tick',
      x: at(index),
      y: scaleY,
      text: formatFigure(step),
      colour: on ? INK : MUTED_INK,
      alpha: alpha * (on ? (index === current ? 1 : 0.7) : 0.26),
      weight: index === current ? 600 : 400,
    };
  });
  return [...marks, ...ticks];
};

const describeDisc = (cells: StageCells): string =>
  cells.count === 0
    ? 'No merge requests merged this year, so the stage holds only the lead block'
    : [
        `A round forest of ${counted(cells.count, 'tree')}`,
        cellKey(cells, 'tree'),
        ...(cells.count > 1 ? ['doubling from one'] : []),
        'from January at the centre to December at the rim',
      ].join(', ');

export const multiplyStage = (cells: StageCells, figures: Multiplied): FrameStage => {
  const homes: CellTarget[] = [];
  discLayout(cells.count)(1, homes);
  for (const [index, home] of homes.entries()) {
    home.colour = mix(COOL, PEACH, monthOfCell(index, cells, figures.monthlyMerges) / 11);
  }
  const total = figures.totalMergedMRs;
  const splits = homes.map((_, index) => splitsAt(index * cells.perCell, total));
  const scaleY = Math.max(SCALE_Y, ...homes.map(({ y }) => y + SCALE_CLEARS));

  return {
    label: describeDisc(cells),
    side: 'left',
    backdrop: 'forest',
    sprite: 'tree',
    cells,
    place: (action, out) => {
      out.length = homes.length;
      for (const [index, home] of homes.entries()) {
        const from = index === 0 ? { x: 0, y: 0 } : (homes[(index - 1) >> 1] ?? home);
        const e = smoother(clamp((action - (splits[index] ?? 0)) / SPLIT));
        const cell = out[index] ?? { ...home, colour: [...home.colour] };
        out[index] = cell;
        cell.x = lerp(from.x, home.x, e);
        cell.y = lerp(from.y, home.y, e);
        cell.scale = index === 0 ? 1 : lerp(0.3, 1, e);
        cell.alpha = index === 0 ? 1 : e;
        cell.colour = home.colour;
      }
    },
    lead: Math.max(0, cells.count - 1),
    key: cells.count
      ? {
          y: scaleY + KEY_GAP,
          lines: [
            { text: cellKey(cells, 'tree'), swatch: { colour: PEACH, shape: 'tree' } },
            { text: 'color runs from january at the center to december at the rim' },
          ],
        }
      : undefined,
    marks: ({ action }) => (cells.count ? scaleMarks(total, cells, scaleY, action) : []),
  };
};
