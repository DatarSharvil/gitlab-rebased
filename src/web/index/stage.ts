import type { Clearing, Ground } from './backdrop';
import type { Rgb } from './palette';
import type { Sprite } from './sprites';

export interface GridPoint {
  x: number;
  y: number;
}

export type StageSide = 'left' | 'right';

export type StageScene = 'cover' | 'cleared';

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
  walker: number;
  hovered?: number;
  spine?: number;
}

interface MarkAt extends GridPoint {
  colour: Rgb;
  alpha: number;
}

export type TextSize = 'label' | 'caption';

export interface TextMark extends MarkAt {
  kind: 'text';
  text: string;
  size: TextSize;
  weight?: number;
  align?: CanvasTextAlign;
  lines?: number;
  beside?: { size: number; suffix?: string };
  wideOnly?: boolean;
}

export type StageMark =
  | (MarkAt & { kind: 'square' | 'outline'; size: number })
  | (MarkAt & { kind: 'circle'; size: number; hover?: number })
  | (MarkAt & { kind: 'heart'; size: number })
  | (MarkAt & { kind: 'sun'; radius: number; horizon: number })
  | (MarkAt & { kind: 'sprite'; sprite: Sprite; size: number; hover?: number })
  | (MarkAt & { kind: 'ring'; radius: number; turn: number })
  | (MarkAt & { kind: 'tick'; text: string; weight: number })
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
  narrow?: Pick<FrameStage, 'key' | 'scenery' | 'marks'>;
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

export const stageGeometry = (width: number, height: number): StageGeometry => {
  const mobile = width < MD_BREAKPOINT;
  const half = mobile ? Math.min(width * 0.4, height * 0.26) : Math.min(width * 0.26, height * 0.41);
  const unit = half / STAGE_HALF;
  const right = mobile ? width * 0.57 : width * 0.72;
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

export const besideRoad = (spine: number, reach: number): number =>
  (spine < 0 ? 1 : -1) * Math.max(0, ROAD_CLEARANCE + reach - Math.abs(spine));

export const stageView = (
  geometry: StageGeometry,
  width: number,
  x: number,
  side: StageSide | undefined,
  pointer?: GridPoint,
  y = geometry.middle,
): StageView => {
  const [from, to] =
    geometry.mobile || !side
      ? [GUTTER, width - GUTTER]
      : side === 'left'
        ? [GUTTER, width / 2]
        : [width / 2, width - GUTTER];
  const { unit } = geometry;
  return {
    unit,
    left: (from - x) / unit,
    right: (to - x) / unit,
    ...(pointer ? { pointer: { x: (pointer.x - x) / unit, y: (pointer.y - y) / unit } } : {}),
  };
};

export const ART = 0.24;

export const artPixel = ({ unit }: StageGeometry): number => Math.max(2, Math.round(ART * unit));
