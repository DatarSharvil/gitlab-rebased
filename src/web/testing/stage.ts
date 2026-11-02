import { FIXTURE_YEAR, FIXTURES } from '../index/frames/figureFixtures';
import {
  artPixel,
  type FrameStage,
  type GridPoint,
  GUTTER,
  type StageGeometry,
  type StageMark,
  type StageMoment,
  stageGeometry,
} from '../index/stage';
import { roadInRoom, roomOnScreen, stageMotion } from '../index/stageTween';
import type { StoryFigures } from '../index/storyFigures';
import { storyFrames } from '../index/storyFrames';

export const SETTLED_MOMENT: StageMoment = { arrive: 1, action: 1, time: 0, walker: 0 };

export const marksOf = (stage: FrameStage, moment: Partial<StageMoment> = {}): StageMark[] => {
  const at = { ...SETTLED_MOMENT, ...moment };
  return [...(stage.scenery?.(at) ?? []), ...(stage.marks?.(at) ?? [])];
};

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
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const TEXT_PX = { label: [11, 9], caption: [10, 8] } as const;
const ADVANCE = 0.74;
const CAP = 0.72;
const KEY = { y: 8, apart: 2.2 } as const;
const ROAD_CELLS = { wide: 6, narrow: 4 } as const;
const ROAD_LINE = { wide: 9, narrow: 8 } as const;
const EYEBROW = { from: 260, below: 88 } as const;

const nameOf = (mark: StageMark) => (mark.kind === 'text' ? `text “${mark.text}”` : mark.kind);

const textBox = (what: string, text: string, px: number, x: number, y: number, align: CanvasTextAlign): Box => {
  const width = text.length * px * ADVANCE;
  const left = align === 'center' ? x - width / 2 : align === 'right' || align === 'end' ? x - width : x;
  return { what, text: true, left, right: left + width, top: y - px * CAP, bottom: y };
};

const boxesOf = (mark: StageMark, geometry: StageGeometry, origin: GridPoint): Box[] => {
  if (mark.alpha < 0.01) return [];
  const { unit, cell, mobile } = geometry;
  const what = nameOf(mark);
  const x = origin.x + mark.x * unit;
  const y = origin.y + mark.y * unit;
  if (mark.kind === 'pixels') {
    const pixel = artPixel(geometry);
    const [left, top] = [Math.round(x), Math.round(y)];
    return mark.pixels.flatMap((dot) =>
      mark.alpha * (dot.alpha ?? 1) < 0.01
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
    return [textBox(what, mark.text, TEXT_PX[mark.size][mobile ? 1 : 0], x, y, mark.align ?? 'left')];
  if (
    mark.kind === 'glow' ||
    mark.kind === 'sun' ||
    mark.kind === 'ring' ||
    mark.kind === 'tick' ||
    mark.kind === 'road'
  )
    return [];
  const half = (mark.size * cell) / 2;
  return [{ what, left: x - half, right: x + half, top: y - half, bottom: y + half }];
};

const keyBoxes = (stage: FrameStage, geometry: StageGeometry, origin: GridPoint): Box[] => {
  const px = TEXT_PX.label[geometry.mobile ? 1 : 0];
  return (stage.key?.lines ?? []).map((line, index) => {
    const half = (line.length * px * ADVANCE) / 2;
    return textBox(
      `key “${line}”`,
      line,
      px,
      Math.min(Math.max(origin.x, GUTTER + half), geometry.width - GUTTER - half),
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
  const stage = stages[index];
  const origin = roomOnScreen(motion, index, stage, geometry);
  const { walk } = motion;
  if (!stage || !walk || !origin) return ['the room is not on the road'];
  const { world } = walk;
  const room = world.rooms[index];
  const moment = { ...SETTLED_MOMENT, spine: roadInRoom(motion, index, stage, geometry) };
  const boxes = [
    ...marksOf(stage, moment)
      .filter(keep)
      .flatMap((mark) => boxesOf(mark, geometry, origin)),
    ...keyBoxes(stage, geometry, origin),
  ];
  const layout = geometry.mobile ? 'narrow' : 'wide';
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
  });
  for (const box of boxes) {
    if (box.left < GUTTER || box.right > width - GUTTER) found.add(`${box.what} off the side`);
    if (box.top < 0 || box.bottom > height) found.add(`${box.what} off the top or bottom`);
    const byEyebrow = !geometry.mobile && box.right > width - EYEBROW.from && box.top < EYEBROW.below;
    if (byEyebrow) found.add(`${box.what} over the eyebrow`);
    const underCopy = room?.side === 'right' ? box.left < width / 2 : box.right > width / 2;
    if (!geometry.mobile && underCopy) found.add(`${box.what} under the copy`);
    if (!world.road) continue;
    for (let row = Math.floor(rowAt(box.top)); row < Math.ceil(rowAt(box.bottom)); row++) {
      if (row < world.road.start - ROAD_CELLS[layout] || row > world.road.end) continue;
      const spine = world.spineX(row) * world.cell;
      const [from, to] = box.text ? [spine - line, spine + line] : [spine - reach, spine + reach + world.cell];
      if (box.right > from && box.left < to) {
        found.add(`${box.what} on the road`);
        break;
      }
    }
  }
  return [...found];
};

export const storyStages = (figures: StoryFigures): (FrameStage | undefined)[] =>
  storyFrames(figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).map(({ stage }) => stage);

export const frameIndex = (figures: StoryFigures, id: string): number =>
  storyFrames(figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).findIndex(
    (frame) => frame.id === id,
  );

export const besideTheRoad = (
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
