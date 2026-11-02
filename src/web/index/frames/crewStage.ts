import type { Clearing } from '../backdrop';
import { CANDLE, LAVENDER, type Rgb, TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE, WHITE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, clamp, type FrameStage, type StageMark, type StageMoment, smooth } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';
import { formatFigure } from './frameFigure';

const TANUKI = [
  '.XX......XX.',
  '.XXX....XXX.',
  'XXXXXXXXXXXX',
  'XXXXXXXXXXXX',
  'XXXXXXXXXXXX',
  '.XXXXXXXXXX.',
  '..XXXXXXXX..',
  '....XXXX....',
] as const;
const TANUKI_SCALE = 2;
const TANUKI_INKS = { ears: [123, 98, 200], face: [155, 125, 224], chin: [94, 72, 170] } as const satisfies Record<
  string,
  Rgb
>;
const EYES = [3, 8] as const;
const EYE_ROW = 4;
const EYE: Rgb = [28, 27, 36];
const GEM_INKS = [TANUKI_ORANGE, TANUKI_PINK, LAVENDER, CANDLE, TANUKI_PURPLE] as const;
const GREY: Rgb = [74, 70, 96];
const GREY_GLINT: Rgb = [111, 105, 144];
const GEM = { size: 3, apart: 5, row: -4 } as const;
const MOST_GEMS = 12;
const SMALL_UNITS = [1, 2, 5, 10, 20, 25, 50] as const;
const LARGE_STEPS = [1, 2, 5] as const;
const ABOVE_GEMS = 4;
const BOB = { size: 0.08, rate: 1.4 } as const;
const SHIMMER = { reach: 14, alpha: 0.35 } as const;
const CLEARING = { cellsPerPixel: 5 / 6, pad: 6 } as const;

const tanukiInk = (row: number): Rgb => (row < 2 ? TANUKI_INKS.ears : row >= 6 ? TANUKI_INKS.chin : TANUKI_INKS.face);

const scaled = (x: number, y: number, colour: Rgb): ArtPixel[] =>
  Array.from({ length: TANUKI_SCALE * TANUKI_SCALE }, (_, index) => ({
    x: x * TANUKI_SCALE + (index % TANUKI_SCALE),
    y: y * TANUKI_SCALE + Math.floor(index / TANUKI_SCALE),
    colour,
  }));

const TANUKI_WIDTH = TANUKI[0].length;
const TANUKI_HEIGHT = TANUKI.length;

const tanukiPixels: ArtPixel[] = TANUKI.flatMap((line, row) =>
  [...line].flatMap((cell, column) => {
    if (cell !== 'X') return [];
    const eye = row === EYE_ROW && EYES.some((at) => at === column);
    return scaled(column - TANUKI_WIDTH / 2, row - TANUKI_HEIGHT, eye ? EYE : tanukiInk(row));
  }),
).map((pixel) => ({ ...pixel, y: pixel.y + GEM.row - ABOVE_GEMS }));

const gemPixels = (body: Rgb, glint: Rgb): ArtPixel[] =>
  Array.from({ length: GEM.size * GEM.size }, (_, index) => ({
    x: index % GEM.size,
    y: Math.floor(index / GEM.size),
    colour: index === 0 ? glint : body,
  }));

const gemsAt = (gems: number): number[] =>
  Array.from({ length: gems }, (_, index) => Math.round((index - (gems - 1) / 2) * GEM.apart - GEM.size / 2));

const gemUnit = (reviewed: number): number => {
  const fits = (unit: number) => Math.ceil(reviewed / unit) <= MOST_GEMS;
  const small = SMALL_UNITS.find(fits);
  if (small) return small;
  for (let decade = 100; ; decade *= 10) {
    const step = LARGE_STEPS.find((each) => fits(decade * each));
    if (step) return decade * step;
  }
};

const clearingOf = (gems: number): Clearing => {
  const cells = (pixels: number) => Math.round(pixels * CLEARING.cellsPerPixel + CLEARING.pad);
  const row = gems * GEM.apart - (GEM.apart - GEM.size);
  return {
    across: cells(Math.max(TANUKI_WIDTH * TANUKI_SCALE, row) / 2),
    up: cells(TANUKI_HEIGHT * TANUKI_SCALE + ABOVE_GEMS - GEM.row),
    down: CLEARING.pad,
  };
};

const gemKey = (unit: number): string =>
  unit === 1
    ? 'One gem = one merge request Duo reviewed'
    : `One gem = ${formatFigure(unit)} merge requests Duo reviewed`;

const crew =
  (gems: number) =>
  ({ arrive, action, time }: StageMoment): StageMark[] => {
    const shown = smooth(arrive);
    const looking = action * gems;
    const tanuki: StageMark = {
      kind: 'pixels',
      x: 0,
      y: ROAD_LEVEL + BOB.size * Math.sin(BOB.rate * time),
      colour: TANUKI_INKS.face,
      alpha: shown,
      pixels: tanukiPixels,
    };
    const row = gemsAt(gems).map((left, index): StageMark => {
      const looked = looking > index + 0.5;
      const colour = looked ? (GEM_INKS[index % GEM_INKS.length] ?? TANUKI_ORANGE) : GREY;
      return {
        kind: 'pixels',
        x: 0,
        y: ROAD_LEVEL,
        colour,
        alpha: shown,
        pixels: gemPixels(colour, looked ? WHITE : GREY_GLINT).map((pixel) => ({
          ...pixel,
          x: pixel.x + left,
          y: pixel.y + GEM.row,
        })),
      };
    });
    const since = looking - (Math.min(gems, Math.floor(looking + 0.5)) - 0.5);
    const shimmer: StageMark = {
      kind: 'glow',
      x: 0,
      y: ROAD_LEVEL + (GEM.row - ABOVE_GEMS - TANUKI_HEIGHT) * ART,
      reach: SHIMMER.reach,
      colour: LAVENDER,
      alpha: looking > 0.5 ? shown * SHIMMER.alpha * clamp(1 - 2 * since) : 0,
    };
    return [shimmer, tanuki, ...row];
  };

export const crewStage = ({ duoReviewedMRs }: Pick<StoryFigures, 'duoReviewedMRs'>): FrameStage => {
  const unit = gemUnit(duoReviewedMRs);
  const gems = Math.ceil(duoReviewedMRs / unit);
  return {
    label: `A tanuki over a row of gems, ${counted(duoReviewedMRs, 'merge request')} Duo reviewed`,
    side: 'left',
    road: ROAD_LEVEL,
    ground: 'rock',
    clearing: clearingOf(gems),
    key: { lines: [gemKey(unit)] },
    marks: crew(gems),
  };
};
