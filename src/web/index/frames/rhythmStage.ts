import { HOT, MUTED_INK, mix, ORANGE, WHITE } from '../palette';
import {
  CELL,
  type CellTarget,
  cellKey,
  type FrameStage,
  type StageCells,
  type StageMark,
  smooth,
  smoother,
} from '../stage';
import { radialSort } from '../stageLayouts';
import { counted } from './frameCopy';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const COLUMN = 2;
const GUTTER = 0.4;
const WIDTH = COLUMN - GUTTER;
const LEFT_EDGE = -12.5;
const BASE_EDGE = 7.5;
const TOP_EDGE = -13;
const LETTER_Y = 9.5;
const KEY_Y = 11.6;
const SUN = { radius: 1.5, gap: 0.6 };
const CAP = { size: WIDTH / CELL, depth: (WIDTH * 4) / 10, sink: 0.15 };

interface RhythmPeak {
  month: number;
  merged: number;
}

export const rhythmPeak = (monthly: readonly number[]): RhythmPeak | undefined => {
  let peak: RhythmPeak | undefined;
  monthly.forEach((merged, month) => {
    if (merged > 0 && merged > (peak?.merged ?? 0)) peak = { month, merged };
  });
  return peak;
};

const cellsPerMonth = (monthly: readonly number[], count: number): number[] => {
  const total = monthly.reduce((sum, merged) => sum + Math.max(0, merged), 0);
  if (total === 0) return monthly.map(() => 0);
  const shares = monthly.map((merged) => (Math.max(0, merged) * count) / total);
  const whole = shares.map(Math.floor);
  let left = count - whole.reduce((sum, cells) => sum + cells, 0);
  const byRemainder = shares.map((share, month) => ({ month, rest: share - Math.floor(share) }));
  byRemainder.sort((a, b) => b.rest - a.rest || a.month - b.month);
  for (const { month } of byRemainder) {
    if (left-- <= 0) break;
    whole[month] = (whole[month] ?? 0) + 1;
  }
  return whole;
};

const rowsFor = (across: number) => Math.floor(((BASE_EDGE - TOP_EDGE) * across) / WIDTH);

const squaresAcross = (tallest: number): number => {
  let across = 2;
  while (across * rowsFor(across) < tallest) across++;
  return across;
};

interface Slot extends CellTarget {
  month: number;
}

const columns = (perMonth: readonly number[]): Slot[] => {
  const across = squaresAcross(Math.max(0, ...perMonth));
  const pitch = WIDTH / across;
  return perMonth.flatMap((cells, month) =>
    Array.from({ length: cells }, (_, k) => ({
      month,
      x: LEFT_EDGE + GUTTER / 2 + COLUMN * month + ((k % across) + 0.5) * pitch,
      y: BASE_EDGE - (Math.floor(k / across) + 0.5) * pitch,
      scale: pitch,
      alpha: 1,
      colour: [...ORANGE] as [number, number, number],
    })),
  );
};

const describe = (cells: StageCells, peak: RhythmPeak | undefined): string => {
  if (cells.count === 0 || !peak) return 'No merge requests merged this year, so the stage holds only the lead block';
  return `Twelve mountains of rock, one for each month, ${cellKey(cells, 'rock')}; ${MONTH_NAMES[peak.month]} is the tallest, with ${counted(peak.merged, 'merge request')}`;
};

const dawn =
  (peak: Slot | undefined) =>
  ({ action }: { action: number }): StageMark[] => {
    if (!peak) return [];
    const rise = smooth((action - 0.4) / 0.5);
    if (rise <= 0) return [];
    const horizon = peak.y - peak.scale / 2;
    return [
      {
        kind: 'sun',
        x: LEFT_EDGE + COLUMN * peak.month + COLUMN / 2,
        y: horizon - (SUN.radius + SUN.gap) * rise,
        radius: SUN.radius,
        horizon,
        colour: HOT,
        alpha: smooth(rise / 0.3),
      },
    ];
  };

const snowcaps =
  (slots: readonly Slot[]) =>
  ({ arrive }: { arrive: number }): StageMark[] => {
    const tops = new Map<number, number>();
    for (const { month, y, scale } of slots) tops.set(month, Math.min(tops.get(month) ?? Infinity, y - scale / 2));
    const alpha = smoother((arrive - 0.6) / 0.4);
    return [...tops]
      .sort(([a], [b]) => a - b)
      .map(([month, top]) => ({
        kind: 'sprite',
        sprite: 'cap',
        x: LEFT_EDGE + COLUMN * month + COLUMN / 2,
        y: top - CAP.depth / 2 + CAP.sink,
        size: CAP.size,
        colour: WHITE,
        alpha,
      }));
  };

const letters = ({ arrive }: { arrive: number }): StageMark[] =>
  [...'JFMAMJJASOND'].map((text, month) => ({
    kind: 'text',
    text,
    x: LEFT_EDGE + COLUMN * month + COLUMN / 2,
    y: LETTER_Y,
    size: 'caption',
    align: 'center',
    colour: MUTED_INK,
    alpha: smoother(arrive) * 0.85,
  }));

export const rhythmStage = (cells: StageCells, monthly: readonly number[]): FrameStage => {
  const peak = rhythmPeak(monthly);
  const slots = radialSort(columns(cellsPerMonth(monthly, peak ? cells.count : 0)));
  const peakSlots = slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => slot.month === peak?.month);
  const top = peakSlots.reduce<(typeof peakSlots)[number] | undefined>(
    (best, at) =>
      !best || at.slot.y < best.slot.y || (at.slot.y === best.slot.y && at.slot.x < best.slot.x) ? at : best,
    undefined,
  );
  const shown = slots.length > 0;

  return {
    label: describe(cells, peak),
    side: 'right',
    backdrop: 'stars',
    sprite: 'rock',
    cells,
    place: (action, out, time) => {
      const heat = smooth((action - 0.4) / 0.4);
      const flicker = heat * (time === undefined ? 1 : 0.6 + 0.4 * Math.sin(2.4 * time)) * 0.5;
      out.length = slots.length;
      slots.forEach((slot, index) => {
        const cell = out[index] ?? { ...slot, colour: [...slot.colour] };
        out[index] = cell;
        cell.x = slot.x;
        cell.y = slot.y;
        cell.scale = slot.scale;
        cell.alpha = time === undefined ? 1 : 0.88 + 0.12 * Math.sin(1.6 * time - 0.7 * slot.month);
        cell.colour = slot.month === peak?.month ? mix(mix(ORANGE, HOT, heat * 0.7), HOT, flicker) : [...ORANGE];
      });
    },
    lead: top?.index ?? 0,
    key: shown
      ? {
          y: KEY_Y,
          lines: [
            { text: 'each mountain is a month' },
            { text: cellKey(cells, 'rock'), swatch: { colour: ORANGE, shape: 'rock' } },
          ],
        }
      : undefined,
    marks: shown ? (moment) => [...dawn(top?.slot)(moment), ...snowcaps(slots)(moment), ...letters(moment)] : undefined,
  };
};
