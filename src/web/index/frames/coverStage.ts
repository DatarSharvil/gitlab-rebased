import type { FrameStage, GridPoint, StageCells, StageGeometry } from '../stage';
import { placeAll } from '../stageLayouts';
import { LEAD_SIZE } from '../stageTween';

const GUTTER = { least: 20, share: 0.05, most: 72 };
const EYEBROW_MIDDLE = { wide: 42, narrow: 86 };
const EYEBROW_END = 2.65;

const gutter = (width: number) => Math.min(Math.max(width * GUTTER.share, GUTTER.least), GUTTER.most);

interface CoverEyebrow {
  right: number;
  middle: number;
}

export const coverEyebrow = ({ width, mobile, cell }: StageGeometry): CoverEyebrow => ({
  right: gutter(width) + cell * EYEBROW_END,
  middle: mobile ? EYEBROW_MIDDLE.narrow : EYEBROW_MIDDLE.wide,
});

export const besideEyebrow = (geometry: StageGeometry): GridPoint => {
  const x = geometry.width - gutter(geometry.width) - (geometry.cell * LEAD_SIZE) / 2;
  return {
    x: (x - geometry.right) / geometry.unit,
    y: (coverEyebrow(geometry).middle - geometry.middle) / geometry.unit,
  };
};

export const coverStage = (cells: StageCells): FrameStage => ({
  label: 'A single square, you, resting after the words Build with GitLab',
  side: 'right',
  cells,
  place: placeAll([]),
  lead: besideEyebrow,
  scene: 'cover',
});
