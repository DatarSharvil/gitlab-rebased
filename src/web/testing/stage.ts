import { FIXTURE_YEAR, FIXTURES } from '../index/frames/figureFixtures';
import {
  ART,
  type ArtPixel,
  artPixel,
  type FrameStage,
  type GridPoint,
  GUTTER,
  layoutOf,
  type StageGeometry,
  type StageMark,
  type StageMoment,
  stageAt,
  stageGeometry,
} from '../index/stage';
import { keysFrom, keyX, MONO_ADVANCE, TYPE } from '../index/stageLayers';
import { roadXInRoom, roomOnScreen, stageMotion } from '../index/stageTween';
import type { StoryFigures } from '../index/storyFigures';
import { storyFrames } from '../index/storyFrames';

export const SETTLED_MOMENT: StageMoment = { arrive: 1, action: 1, time: 0, head: 0 };

export const marksOf = (stage: FrameStage, moment: Partial<StageMoment> = {}): StageMark[] => {
  const at = { ...SETTLED_MOMENT, ...moment };
  return [...(stage.scenery?.(at) ?? []), ...(stage.marks?.(at) ?? [])];
};

export const focusAt = (stage: FrameStage | undefined, roadX?: number): GridPoint | undefined => {
  const focus = stage?.focus?.(roadX === undefined ? {} : { roadX });
  return focus && { x: focus.x + (focus.art?.x ?? 0) * ART, y: focus.y + (focus.art?.y ?? 0) * ART };
};

export const dotsOf = (marks: readonly StageMark[]): (GridPoint & Pick<ArtPixel, 'colour'>)[] =>
  marks.flatMap((mark) =>
    mark.kind === 'pixels'
      ? mark.pixels.map((dot) => ({
          x: mark.x + (dot.x + 0.5) * ART,
          y: mark.y + (dot.y + 0.5) * ART,
          colour: dot.colour,
        }))
      : [],
  );

export const nearest = (point: GridPoint | undefined, dots: readonly GridPoint[]): number =>
  point ? Math.min(...dots.map(({ x, y }) => Math.hypot(x - point.x, y - point.y))) : Number.POSITIVE_INFINITY;

export const textsOf = (stage: FrameStage, moment: Partial<StageMoment> = {}): string[] =>
  marksOf(stage, moment).flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []));

export const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
] as const;

type Viewport = { width: number; height: number };

interface Box {
  what: string;
  text?: boolean;
  phrase?: boolean;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const CAP = 0.72;
const SOLID = 0.6;
const KEY = { y: 8, apart: 2.2 } as const;
const ROAD_CELLS = { wide: 6, narrow: 4 } as const;
const ROAD_LINE = { wide: 9, narrow: 8 } as const;
const EYEBROW = { from: 260, below: 88 } as const;

const nameOf = (mark: StageMark) => (mark.kind === 'text' ? `text “${mark.text}”` : mark.kind);

const textBox = (what: string, text: string, px: number, x: number, y: number, align: CanvasTextAlign): Box => {
  const width = text.length * px * MONO_ADVANCE;
  const left = align === 'center' ? x - width / 2 : align === 'right' || align === 'end' ? x - width : x;
  return { what, text: true, phrase: /\s/.test(text), left, right: left + width, top: y - px * CAP, bottom: y };
};

const boxesOf = (mark: StageMark, geometry: StageGeometry, origin: GridPoint, least = 0.01): Box[] => {
  if (mark.alpha < least) return [];
  const { unit, cell, mobile } = geometry;
  const what = nameOf(mark);
  const x = origin.x + mark.x * unit;
  const y = origin.y + mark.y * unit;
  if (mark.kind === 'pixels') {
    const pixel = artPixel(geometry);
    const [left, top] = [Math.round(x), Math.round(y)];
    return mark.pixels.flatMap((dot) =>
      mark.alpha * (dot.alpha ?? 1) < least
        ? []
        : [
            {
              what,
              left: left + dot.x * pixel,
              right: left + (dot.x + 1) * pixel,
              top: top + dot.y * pixel,
              bottom: top + (dot.y + 1) * pixel,
            },
          ],
    );
  }
  if (mark.kind === 'text')
    return [textBox(what, mark.text, TYPE[mark.size][layoutOf(mobile)], x, y, mark.align ?? 'left')];
  if (mark.kind === 'glow' || mark.kind === 'road') return [];
  const half = (mark.size * cell) / 2;
  return [{ what, left: x - half, right: x + half, top: y - half, bottom: y + half }];
};

const keyBoxes = (stage: FrameStage, geometry: StageGeometry, origin: GridPoint, from: number): Box[] => {
  const px = TYPE.label[layoutOf(geometry.mobile)];
  return (stage.key?.lines ?? []).map((line, index) => {
    return textBox(
      `key “${line}”`,
      line,
      px,
      keyX(line, px, origin.x, geometry.width, from),
      origin.y + KEY.y * geometry.unit + index * px * KEY.apart + px / 2,
      'center',
    );
  });
};

export const trespasses = (
  stages: readonly (FrameStage | undefined)[],
  index: number,
  { width, height }: Viewport,
  keep: (mark: StageMark) => boolean = () => true,
): string[] => {
  const geometry = stageGeometry(width, height);
  const motion = stageMotion(stages, index, 1, geometry, true);
  const stage = stageAt(stages[index], geometry.mobile);
  const origin = roomOnScreen(motion, index, stage, geometry);
  const { walk } = motion;
  if (!stage || !walk || !origin) return ['the room is not on the road'];
  const { world } = walk;
  const room = world.rooms[index];
  const moment = { ...SETTLED_MOMENT, roadX: roadXInRoom(motion, index, stage, geometry) };
  const figures = (stage.marks?.(moment) ?? [])
    .filter((mark) => keep(mark) && mark.kind !== 'text')
    .flatMap((mark) => boxesOf(mark, geometry, origin, SOLID));
  const boxes = [
    ...marksOf(stage, moment)
      .filter(keep)
      .flatMap((mark) => boxesOf(mark, geometry, origin)),
    ...keyBoxes(stage, geometry, origin, room ? keysFrom(world, room.row) : GUTTER),
  ];
  const layout = layoutOf(geometry.mobile);
  const reach = ROAD_CELLS[layout] * world.cell;
  const line = ROAD_LINE[layout];
  const rowAt = (y: number) => walk.camera + (y - geometry.middle) / world.cell;
  const found = new Set<string>();
  const texts = boxes.filter((box) => box.text);
  texts.forEach((box, at) => {
    for (const other of texts.slice(at + 1)) {
      const meet = box.right > other.left && box.left < other.right && box.bottom > other.top && box.top < other.bottom;
      if (meet) found.add(`${box.what} over ${other.what}`);
    }
    const figure = figures.find(
      (other) =>
        box.phrase &&
        box.right > other.left &&
        box.left < other.right &&
        box.bottom > other.top &&
        box.top < other.bottom,
    );
    if (figure) found.add(`${box.what} over a ${figure.what}`);
  });
  for (const box of boxes) {
    if (box.left < GUTTER || box.right > width - GUTTER) found.add(`${box.what} off the side`);
    if (box.top < 0 || box.bottom > height) found.add(`${box.what} off the top or bottom`);
    const byEyebrow = !geometry.mobile && box.right > width - EYEBROW.from && box.top < EYEBROW.below;
    if (byEyebrow) found.add(`${box.what} over the eyebrow`);
    const underCopy = room?.side === 'right' ? box.left < width / 2 : box.right > width / 2;
    if (!geometry.mobile && underCopy) found.add(`${box.what} under the copy`);
    if (!world.road || (geometry.mobile && !box.text)) continue;
    for (let row = Math.floor(rowAt(box.top)); row < Math.ceil(rowAt(box.bottom)); row++) {
      if (row < world.road.start - ROAD_CELLS[layout] || row > world.road.end) continue;
      const roadX = world.roadX(row) * world.cell;
      const [from, to] = box.text ? [roadX - line, roadX + line] : [roadX - reach, roadX + reach + world.cell];
      if (box.right > from && box.left < to) {
        found.add(`${box.what} on the road`);
        break;
      }
    }
  }
  return [...found];
};

export const figureSpan = (
  stages: readonly (FrameStage | undefined)[],
  index: number,
  { width, height }: Viewport,
): { left: number; right: number } => {
  const geometry = stageGeometry(width, height);
  const motion = stageMotion(stages, index, 1, geometry, true);
  const stage = stageAt(stages[index], geometry.mobile);
  const origin = roomOnScreen(motion, index, stage, geometry);
  const moment = { ...SETTLED_MOMENT, roadX: origin && stage ? roadXInRoom(motion, index, stage, geometry) : 0 };
  const boxes =
    stage && origin
      ? (stage.marks?.(moment) ?? [])
          .filter(({ kind }) => kind !== 'text')
          .flatMap((mark) => boxesOf(mark, geometry, origin))
      : [];
  return { left: Math.min(...boxes.map(({ left }) => left)), right: Math.max(...boxes.map(({ right }) => right)) };
};

export const storyStages = (figures: StoryFigures): (FrameStage | undefined)[] =>
  storyFrames(figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).map(({ stage }) => stage);

export const frameIndex = (figures: StoryFigures, id: string): number =>
  storyFrames(figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).findIndex(
    (frame) => frame.id === id,
  );

export const trespassingMarks = (
  figures: StoryFigures,
  id: string,
  keep?: (mark: StageMark) => boolean,
): Record<string, string[]> => {
  const stages = storyStages(figures);
  const index = frameIndex(figures, id);
  return Object.fromEntries(
    VIEWPORTS.flatMap((viewport) => {
      const found = trespasses(stages, index, viewport, keep);
      return found.length ? [[`${viewport.width}×${viewport.height}`, found]] : [];
    }),
  );
};
