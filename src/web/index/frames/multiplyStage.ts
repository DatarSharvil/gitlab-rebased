import { COOL, INK, MUTED_INK, mix, PEACH } from '../palette';
import {
  type CellTarget,
  cellKey,
  clamp,
  type FrameStage,
  lerp,
  type StageCells,
  type StageMark,
  type StageMoment,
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
const LABEL_GAP_PX = 6;
const MONO_ADVANCE = 0.6;
const PHONE_UNIT = 12;
const DESKTOP_UNIT = 24;

const splitsAt = (merges: number, total: number): number =>
  total < 1 ? 0 : (SPLITS_BY * Math.log(merges + 1)) / Math.log(total + 1);

export const multipliedAt = (action: number, total: number): number =>
  total < 1 ? 0 : Math.min(Math.max(Math.round(Math.exp((action / SPLITS_BY) * Math.log(total + 1)) - 1), 1), total);

export const doublings = (total: number): number[] => {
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

const labelsShown = (steps: readonly number[], at: (index: number) => number, px: number, unit: number) => {
  const width = (index: number) => formatFigure(steps[index] ?? 0).length * px * MONO_ADVANCE;
  const clears = (from: number, to: number) =>
    (at(to) - at(from)) * unit >= (width(from) + width(to)) / 2 + LABEL_GAP_PX;
  const shown = [0];
  const last = steps.length - 1;
  for (let index = 1; index < last; index++) {
    if (clears(shown.at(-1) ?? 0, index)) shown.push(index);
  }
  while (shown.length > 1 && !clears(shown.at(-1) ?? 0, last)) shown.pop();
  if (last > 0) shown.push(last);
  return new Set(shown);
};

const scaleMarks = (
  total: number,
  cells: StageCells,
  scaleY: number,
  { action, mobile, view }: StageMoment,
): StageMark[] => {
  const unit = view?.unit ?? (mobile ? PHONE_UNIT : DESKTOP_UNIT);
  const steps = doublings(total);
  const marks: StageMark[] = [];
  for (const [index, step] of steps.entries()) {
    if (index === 0) continue;
    const pulse = (action - splitsAt(step, total)) / 0.1;
    if (pulse <= 0 || pulse >= 1) continue;
    const half = (Math.sqrt(Math.ceil(step / cells.perCell) / Math.PI) + 1) * (1 + 0.45 * pulse);
    marks.push({ kind: 'outline', x: 0, y: 0, size: (half * 2) / 0.82, colour: INK, alpha: (1 - pulse) * 0.55 });
  }
  const alpha = smoother((action - 0.04) / 0.25);
  if (alpha < 0.02) return marks;
  const px = mobile ? 9 : 11;
  const at = (index: number) => (steps.length > 1 ? -SCALE_WIDTH / 2 + (index * SCALE_WIDTH) / (steps.length - 1) : 0);
  const shown = labelsShown(steps, at, px, unit);
  const reached = multipliedAt(action, total);
  const current = steps.findLastIndex((step) => step <= reached);
  for (const [index, step] of steps.entries()) {
    const on = index <= current;
    const colour = on ? INK : MUTED_INK;
    const shade = alpha * (on ? (index === current ? 1 : 0.7) : 0.26);
    marks.push({
      kind: 'square',
      x: at(index),
      y: scaleY - (px + 2.5) / unit,
      size: 5 / (unit * 0.82),
      colour,
      alpha: shade,
    });
    if (shown.has(index)) {
      marks.push({
        kind: 'text',
        text: formatFigure(step),
        x: at(index),
        y: scaleY + (px * 0.35) / unit,
        px,
        weight: index === current ? 600 : 400,
        align: 'center',
        colour,
        alpha: shade,
      });
    }
  }
  return marks;
};

const describeDisc = (cells: StageCells): string =>
  cells.count === 0
    ? 'No merge requests merged this year, so the stage holds only the lead block'
    : [
        `A disc of ${counted(cells.count, 'square')}`,
        cellKey(cells),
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
            { text: cellKey(cells), swatch: { colour: PEACH, shape: 'square' } },
            { text: 'color runs from january at the center to december at the rim' },
          ],
        }
      : undefined,
    marks: (moment) => (cells.count ? scaleMarks(total, cells, scaleY, moment) : []),
  };
};
