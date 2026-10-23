import { formatFigure } from './frames/frameFigure';
import type { Rgb } from './palette';

export interface GridPoint {
  x: number;
  y: number;
}

export interface CellTarget extends GridPoint {
  scale: number;
  alpha: number;
  colour: [number, number, number];
}

export type StageSide = 'left' | 'right';

export type StageScene = 'cover' | 'alone' | 'finale' | 'cleared';

export interface StageCells {
  count: number;
  perCell: number;
}

export interface StageView {
  unit: number;
  left: number;
  right: number;
  pointer?: GridPoint;
}

export interface StageMoment {
  arrive: number;
  action: number;
  time: number;
  mobile: boolean;
  view?: StageView;
}

interface MarkAt extends GridPoint {
  colour: Rgb;
  alpha: number;
}

export type StageMark =
  | (MarkAt & { kind: 'square' | 'circle' | 'outline'; size: number })
  | (MarkAt & { kind: 'text'; text: string; px: number; weight?: number; align?: CanvasTextAlign });

export interface KeyLine {
  text: string;
  swatch?: { colour: Rgb; shape: 'square' | 'circle' };
}

export interface StageKey {
  x?: number;
  y: number;
  lines: readonly KeyLine[];
}

export interface FrameStage {
  label: string;
  side: StageSide;
  cells: StageCells;
  place: (action: number, out: CellTarget[], time?: number) => void;
  lead?: number | GridPoint | ((geometry: StageGeometry) => GridPoint);
  scene?: StageScene;
  key?: StageKey;
  marks?: (moment: StageMoment) => readonly StageMark[];
}

const FINALE_HASTE = 2.6;

export const stageHaste = (stage: FrameStage | undefined): number => (stage?.scene === 'finale' ? FINALE_HASTE : 1);

export const stagePulses = (stage: FrameStage | undefined): boolean =>
  stage?.scene === 'cover' || stage?.scene === 'alone';

export const stageClears = (stage: FrameStage | undefined): boolean => stage?.scene === 'cleared';

export const stageGrounded = (stage: FrameStage | undefined): boolean => stage?.scene === 'cover';

const MOST_CELLS = 400;

export const stageCells = (merged: number): StageCells => {
  const perCell = Math.max(1, Math.ceil(merged / MOST_CELLS));
  return { count: Math.ceil(Math.max(0, merged) / perCell), perCell };
};

export const cellKey = ({ perCell }: StageCells): string =>
  perCell === 1 ? 'each square is one merge request' : `each square is ${formatFigure(perCell)} merge requests`;

export const clamp = (value: number): number => Math.min(Math.max(value, 0), 1);

export const smooth = (value: number): number => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

export const smoother = (value: number): number => {
  const t = clamp(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

export const breath = (time: number): number => 1 + 0.12 * Math.sin(1.3 * time);

export const LEAD_IN = 1.1;

export const stageAt = (
  scroll: number,
  stretches: readonly { start: number; end: number }[],
): { frame: number; progress: number } => {
  const frame = Math.max(
    0,
    stretches.findLastIndex(({ start }) => start <= scroll),
  );
  const stretch = stretches[frame];
  if (!stretch) return { frame, progress: 0 };
  const length = stretch.end - stretch.start;
  return { frame, progress: length > 0 ? clamp((scroll - stretch.start) / length) : 1 };
};

export const stageProgress = (progress: number) => (LEAD_IN + progress) / (LEAD_IN + 1);

export const stagePhases = (progress: number) => ({
  hop: clamp((progress - 0.08) / 0.42),
  arrive: clamp((progress - 0.3) / 0.62),
  action: clamp((progress - 0.42) / 0.52),
});

export const SETTLED = stagePhases(1);

const MD_BREAKPOINT = 768;

export interface StageGeometry {
  width: number;
  height: number;
  mobile: boolean;
  right: number;
  left: number;
  middle: number;
  unit: number;
  cell: number;
}

export const stageGeometry = (width: number, height: number): StageGeometry => {
  const mobile = width < MD_BREAKPOINT;
  const half = mobile ? Math.min(width * 0.46, height * 0.26) : Math.min(width * 0.26, height * 0.41);
  const unit = half / 14.2;
  const right = mobile ? width * 0.5 : width * 0.72;
  return {
    width,
    height,
    mobile,
    right,
    left: mobile ? right : width * 0.28,
    middle: mobile ? height * 0.68 : height * 0.5,
    unit,
    cell: unit * 0.82,
  };
};

const onLeft = (side: StageSide) => (side === 'left' ? 1 : 0);

export const stageCentreX = (geometry: StageGeometry, from: StageSide, to: StageSide, progress: number): number =>
  lerp(geometry.right, geometry.left, lerp(onLeft(from), onLeft(to), smooth(progress / 0.5)));

const GUTTER = 16;

export const stageView = (
  geometry: StageGeometry,
  width: number,
  x: number,
  side: StageSide,
  pointer?: GridPoint,
): StageView => {
  const [from, to] = geometry.mobile
    ? [GUTTER, width - GUTTER]
    : side === 'left'
      ? [GUTTER, width / 2]
      : [width / 2, width - GUTTER];
  const { unit } = geometry;
  return {
    unit,
    left: (from - x) / unit,
    right: (to - x) / unit,
    ...(pointer ? { pointer: { x: (pointer.x - x) / unit, y: (pointer.y - geometry.middle) / unit } } : {}),
  };
};
