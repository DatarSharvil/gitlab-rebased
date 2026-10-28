import { type Rgb, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, type FrameStage, type StageMoment, smooth } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';
import { formatFigure } from './frameFigure';

const MOST_FOOTPRINTS = 60;
const SMALL_UNITS = [1, 2, 5, 10, 20, 25, 50] as const;
const LARGE_STEPS = [1, 2, 5] as const;
const UNTROD: Rgb = [94, 88, 120];
const TRAIL = { nearest: -6, farthest: -45, widest: 8, lanePitch: 3, foot: 2, laneDepth: 3 } as const;

export const stepUnit = (merged: number): number => {
  const fits = (unit: number) => Math.ceil(merged / unit) <= MOST_FOOTPRINTS;
  const small = SMALL_UNITS.find(fits);
  if (small) return small;
  for (let decade = 100; ; decade *= 10) {
    const step = LARGE_STEPS.find((each) => fits(decade * each));
    if (step) return decade * step;
  }
};

export interface Footprint {
  x: number;
  y: number;
}

const laneRow = (lane: number) => {
  const depth = Math.floor(lane / 2);
  return lane % 2 ? 1 + depth * TRAIL.laneDepth : -TRAIL.foot - 1 - depth * TRAIL.laneDepth;
};

export const footprints = (merged: number): Footprint[] => {
  if (merged <= 0) return [];
  const count = Math.ceil(merged / stepUnit(merged));
  const reach = TRAIL.nearest - TRAIL.farthest;
  const stride = count > 1 ? Math.min(reach / (count - 1), TRAIL.widest) : 0;
  const lanes = stride > 0 ? 2 * Math.max(1, Math.ceil(TRAIL.lanePitch / (2 * stride))) : 2;
  return Array.from({ length: count }, (_, step) => ({
    x: TRAIL.nearest - Math.round((count - 1 - step) * stride),
    y: laneRow(step % lanes),
  }));
};

const footPixels = ({ x, y }: Footprint, colour: Rgb): ArtPixel[] =>
  [0, 1].flatMap((row) => [0, 1].map((column) => ({ x: x + column, y: y + row, colour })));

export const footprintKey = (merged: number): string => {
  const unit = stepUnit(merged);
  return unit === 1 ? 'One footprint = one merged change' : `One footprint = ${formatFigure(unit)} merged changes`;
};

export const roadStage = ({ totalMergedMRs }: Pick<StoryFigures, 'totalMergedMRs'>): FrameStage => {
  const trail = footprints(totalMergedMRs);
  return {
    label: totalMergedMRs
      ? `Footprints along the road behind you, ${counted(totalMergedMRs, 'merged change')}`
      : 'An open road with no footprints yet',
    side: 'left',
    road: ROAD_LEVEL,
    backdrop: 'cells',
    ...(trail.length ? { key: { y: 8, lines: [footprintKey(totalMergedMRs)] } } : {}),
    marks: ({ arrive, walker }: StageMoment) =>
      trail.length
        ? [
            {
              kind: 'pixels',
              x: 0,
              y: ROAD_LEVEL,
              colour: UNTROD,
              alpha: smooth(arrive),
              pixels: trail.flatMap((print) =>
                footPixels(print, walker >= (print.x + TRAIL.foot) * ART ? TANUKI_ORANGE : UNTROD),
              ),
            },
          ]
        : [],
  };
};
