import { INK, MUTED_INK, mix, ORANGE, type Rgb, WHITE } from '../palette';
import {
  clamp,
  type FrameStage,
  type GridPoint,
  HALF_CELL,
  type StageCells,
  type StageMark,
  type StageMoment,
  smooth,
  smoother,
  type TextSize,
} from '../stage';
import { placeAll } from '../stageLayouts';
import { type BestTrack, bestTracks, type PersonalBests } from './personalBestsFrame';

const DIM: Rgb = [150, 148, 175];
const SPAN_FROM: Rgb = [128, 126, 152];
const SPAN_TO: Rgb = [236, 234, 248];

const SLOTS = 12;
const SPACING = 1.3;
const FIRST_X = -7.15;
const ROWS: Record<number, readonly number[]> = { 1: [0], 2: [-2.8, 2.8], 3: [-5.6, 0, 5.6] };
const STARTS = [0.12, 0.4, 0.66];
const LIGHTING = 0.25;
const RING = 14.5;
const KEY_Y = 10.4;
const FLAG = { size: 0.9, pole: 0.32, rise: 0.95, clear: 0.75 } as const;

const slotX = (slot: number) => Math.round((FIRST_X + slot * SPACING) * 100) / 100;

const square = (x: number, y: number, size: number, alpha: number, colour: Rgb): StageMark => ({
  kind: 'square',
  x,
  y,
  size,
  alpha,
  colour,
});

const trackMarks = (track: BestTrack, row: number, lit: number, appear: number): StageMark[] => {
  const marks: StageMark[] = [];
  const from = Math.min(track.usualAt, track.bestAt);
  const to = Math.max(track.usualAt, track.bestAt);
  for (let slot = 0; slot < SLOTS; slot++) {
    const x = slotX(slot);
    if (slot === track.usualAt) marks.push(square(x, row, 1.3, appear * (0.5 + 0.5 * smooth(lit * 4)), WHITE));
    else if (slot === track.bestAt) {
      const glow = smooth((lit - 0.85) / 0.15);
      marks.push(square(x, row, 1.4, appear * (0.2 + 0.8 * glow), mix(DIM, ORANGE, glow)));
      if (glow > 0)
        marks.push({
          kind: 'sprite',
          sprite: track.bestAt < 4 ? 'flag' : 'pennant',
          x: x + (track.bestAt < 4 ? FLAG.pole : -FLAG.pole),
          y: row - FLAG.rise * glow,
          size: FLAG.size,
          colour: ORANGE,
          alpha: appear * glow,
        });
    } else if (slot > from && slot < to) {
      const along = Math.abs(slot - track.usualAt) / Math.abs(track.bestAt - track.usualAt);
      const on = smooth((lit * 1.25 - along) / 0.25);
      marks.push(square(x, row, 1.12, appear * (0.2 + 0.7 * on), mix(SPAN_FROM, SPAN_TO, along)));
    } else marks.push(square(x, row, 1.12, appear * 0.16, DIM));
  }
  const top = row - 0.53;
  const left = slotX(0) - HALF_CELL;
  const right = slotX(SLOTS - 1) + HALF_CELL;
  const told = appear * smooth((lit - 0.75) / 0.25);
  const best = slotX(track.bestAt);
  const text = (
    content: string,
    x: number,
    y: number,
    lines: number,
    alpha: number,
    colour: Rgb,
    align: CanvasTextAlign,
    weight = 400,
    size: TextSize = 'caption',
  ): StageMark => ({ kind: 'text', text: content, x, y, lines, alpha, colour, align, weight, size });
  marks.push(
    text(track.name.toUpperCase(), left, top, -2.6, appear, MUTED_INK, 'left'),
    text(track.delta, right, top, -2.6, told, INK, 'right', 500),
    track.bestAt < 4
      ? text(track.best, best + FLAG.clear, top, -1, told, INK, 'left', 600, 'label')
      : text(track.best, best - FLAG.clear, top, -1, told, INK, 'right', 600, 'label'),
    text(track.usual, slotX(track.usualAt), row + 0.53, 1.5, appear * smooth(lit * 3), MUTED_INK, 'center'),
  );
  return marks;
};

const describe = (tracks: readonly BestTrack[]): string =>
  tracks.length
    ? `Your personal bests against your usual: ${tracks
        .map(({ name, best, usual, delta }) => `${name} ${best}, ${usual}, ${delta.replace('▲ ', '')}`)
        .join('; ')}`
    : 'No personal bests to set against your usual yet, so the stage holds only the lead block';

const parked = (count: number) =>
  Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * 2 * Math.PI;
    return {
      x: Math.cos(angle) * RING,
      y: Math.sin(angle) * RING,
      scale: 0.5,
      alpha: 0,
      colour: [...WHITE] as [number, number, number],
    };
  });

export const personalBestsStage = (cells: StageCells, bests: PersonalBests): FrameStage => {
  const tracks = bestTracks(bests);
  const rows = ROWS[tracks.length] ?? [];
  const [first] = tracks;
  const lead: GridPoint = first ? { x: slotX(first.bestAt), y: rows[0] ?? 0 } : { x: 0, y: 0 };
  return {
    label: describe(tracks),
    side: 'left',
    backdrop: 'void',
    sprite: 'stone',
    cells,
    place: placeAll(parked(cells.count)),
    lead,
    key: tracks.length
      ? {
          x: FIRST_X - HALF_CELL,
          y: KEY_Y,
          lines: [
            { text: 'each trail runs from your usual to your best' },
            { text: 'your usual', swatch: { colour: INK, shape: 'stone' } },
            { text: 'your best', swatch: { colour: ORANGE, shape: 'flag' } },
          ],
        }
      : undefined,
    marks: ({ arrive, action }: StageMoment) => {
      const appear = smoother(arrive / 0.7);
      return tracks.flatMap((track, index) =>
        trackMarks(track, rows[index] ?? 0, clamp((action - (STARTS[index] ?? 0)) / LIGHTING), appear),
      );
    },
  };
};
