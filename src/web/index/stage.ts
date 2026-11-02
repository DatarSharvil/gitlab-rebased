import type { Clearing, Ground } from './backdrop';
import type { Rgb } from './palette';

export interface GridPoint {
  x: number;
  y: number;
}

export type StageSide = 'left' | 'right';

export type StageScene = 'cover' | 'cleared';

export interface StageMoment {
  arrive: number;
  action: number;
  time: number;
  head: number;
  roadX?: number;
}

interface MarkAt extends GridPoint {
  colour: Rgb;
  alpha: number;
}

export type TextSize = 'label' | 'caption';

interface TextMark extends MarkAt {
  kind: 'text';
  text: string;
  size: TextSize;
  align?: CanvasTextAlign;
}

export type StageMark =
  | (MarkAt & { kind: 'square'; size: number })
  | (MarkAt & { kind: 'heart'; size: number })
  | (MarkAt & { kind: 'pixels'; pixels: readonly ArtPixel[] })
  | (MarkAt & { kind: 'road'; pixels: readonly ArtPixel[] })
  | (MarkAt & { kind: 'glow'; reach: number })
  | TextMark;

export interface ArtPixel {
  x: number;
  y: number;
  colour: Rgb;
  alpha?: number;
}

export interface StageFocus extends GridPoint {
  art?: GridPoint;
  road?: boolean;
}

export interface StageKey {
  lines: readonly string[];
}

export interface FrameStage {
  label: string;
  side?: StageSide;
  road?: number;
  straight?: number;
  reach?: number;
  part?: number;
  scene?: StageScene;
  ground?: Ground;
  clearing?: Clearing;
  key?: StageKey;
  scenery?: (moment: StageMoment) => readonly StageMark[];
  marks?: (moment: StageMoment) => readonly StageMark[];
  focus?: (moment: Pick<StageMoment, 'roadX'>) => StageFocus;
  narrow?: Pick<FrameStage, 'key' | 'scenery' | 'marks' | 'focus'>;
}

export const stageAt = (stage: FrameStage | undefined, mobile: boolean): FrameStage | undefined =>
  mobile && stage?.narrow ? { ...stage, ...stage.narrow } : stage;

export const checked = (x: number, y: number): boolean => (((x + y) % 2) + 2) % 2 === 0;

export const pixelRect = (
  left: number,
  top: number,
  width: number,
  height: number,
  colour: Rgb,
  alpha = 1,
): ArtPixel[] =>
  Array.from({ length: width * height }, (_, index) => ({
    x: left + (index % width),
    y: top + Math.floor(index / width),
    colour,
    alpha,
  }));

export const stageClears = (stage: FrameStage | undefined): boolean => stage?.scene === 'cleared';

export const stageGrounded = (stage: FrameStage | undefined): boolean => stage?.scene === 'cover';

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

export const MD_BREAKPOINT = 768;

export type Layout = 'wide' | 'narrow';

export const layoutOf = (mobile: boolean): Layout => (mobile ? 'narrow' : 'wide');

export const STAGE_HALF = 14.2;

export const CELL = 0.82;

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

const HALF: Record<Layout, { width: number; height: number }> = {
  wide: { width: 0.26, height: 0.41 },
  narrow: { width: 0.55, height: 0.3 },
};

export const stageGeometry = (width: number, height: number): StageGeometry => {
  const mobile = width < MD_BREAKPOINT;
  const share = HALF[layoutOf(mobile)];
  const unit = Math.min(width * share.width, height * share.height) / STAGE_HALF;
  const right = mobile ? width * 0.5 : width * 0.72;
  return {
    width,
    height,
    mobile,
    right,
    left: mobile ? right : width * 0.28,
    middle: mobile ? height * 0.68 : height * 0.5,
    unit,
    cell: unit * CELL,
  };
};

const onLeft = (side: StageSide) => (side === 'left' ? 1 : 0);

export const stageCentreX = (geometry: StageGeometry, from: StageSide, to: StageSide, progress: number): number =>
  lerp(geometry.right, geometry.left, lerp(onLeft(from), onLeft(to), smooth(progress / 0.5)));

export const GUTTER = 16;

const ROAD_CLEARANCE = 3.5;

export const besideRoad = (roadX: number, reach: number): number =>
  (roadX < 0 ? 1 : -1) * Math.max(0, ROAD_CLEARANCE + reach - Math.abs(roadX));

export const ART = 0.24;

export const artPixel = ({ unit }: Pick<StageGeometry, 'unit'>): number => Math.max(2, Math.round(ART * unit));

export const artScaleAtMost = (width: number): number => {
  const unit = (width * HALF[layoutOf(width < MD_BREAKPOINT)].width) / STAGE_HALF;
  return Math.max(unit, artPixel({ unit }) / ART);
};
