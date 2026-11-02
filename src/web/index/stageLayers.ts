import { BG, css, INK, MONO, MUTED_INK, type Rgb } from './palette';
import { roadColour } from './road';
import {
  artPixel,
  type FrameStage,
  type GridPoint,
  GUTTER,
  type Layout,
  layoutOf,
  type StageGeometry,
  type StageKey,
  type StageMark,
  type StageMoment,
  smooth,
  smoother,
  stageAt,
  stageClears,
  type TextSize,
} from './stage';
import { roadXInRoom, roomOnScreen, type StageMotion, type Walk, worldOnScreen } from './stageTween';
import type { Layer, StoryScene } from './storyPainter';
import type { World } from './world';

const CORE = css(BG);

const colours = new Map<number, string>();
const quarter = (value: number) => (value > 251 ? 255 : Math.max(0, value | 0) & ~3);
const rgb = ([r, g, b]: Rgb) => {
  const key = (quarter(r) << 16) | (quarter(g) << 8) | quarter(b);
  let colour = colours.get(key);
  if (!colour) {
    colour = `rgb(${quarter(r)},${quarter(g)},${quarter(b)})`;
    colours.set(key, colour);
  }
  return colour;
};

export const TYPE: Record<TextSize, Record<Layout, number>> = {
  label: { wide: 11, narrow: 9 },
  caption: { wide: 10, narrow: 8 },
};
const TRACKING = 0.14;
export const MONO_ADVANCE = 0.6 + TRACKING;
const KEY_Y = 8;

const HEART = ['.x.x.', 'xxxxx', '.xxx.', '..x..'];

const block = (context: CanvasRenderingContext2D, x: number, y: number, size: number) => {
  const side = Math.max(1, Math.round(size));
  context.fillRect(Math.round(x - side / 2), Math.round(y - side / 2), side, side);
};

const GLOW_CORE = 0.26;

const glow = (context: CanvasRenderingContext2D, { x, y }: GridPoint, radius: number, colour: Rgb, alpha: number) => {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, css(colour, GLOW_CORE));
  gradient.addColorStop(1, css(colour, 0));
  context.globalAlpha = alpha;
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const pxOf = (size: TextSize, geometry: StageGeometry) => TYPE[size][layoutOf(geometry.mobile)];

const fontOf = (px: number) => `400 ${px}px ${MONO}`;

type View = { geometry: StageGeometry; x: number; y: number; road?: RoadCells; keysFrom?: number };

type RoadCells = { cell: number; at: (x: number, y: number) => GridPoint };

const tracked = (context: CanvasRenderingContext2D, px: number) => {
  if ('letterSpacing' in context) context.letterSpacing = `${Math.round(px * TRACKING * 10) / 10}px`;
};

const marksLayer = ({ geometry, x: cx, y: cy, road }: View, marks: readonly StageMark[], alpha = 1): Layer => ({
  alpha,
  draw: (context) => {
    const { unit, cell } = geometry;
    const at = (x: number, y: number) => ({ x: cx + x * unit, y: cy + y * unit });
    const base = context.globalAlpha;
    const paint = (alpha: number, colour: Rgb) => {
      context.globalAlpha = base * alpha;
      context.fillStyle = rgb(colour);
    };
    const square = ({ x, y }: GridPoint, size: number) => block(context, x, y, size);
    const write = (text: string, { x, y }: GridPoint, font: string, align: CanvasTextAlign) => {
      context.font = font;
      tracked(context, pxOf('label', geometry));
      context.textAlign = align;
      context.textBaseline = 'alphabetic';
      context.fillText(text.toUpperCase(), x, y);
    };
    const pixel = artPixel(geometry);
    for (const mark of marks) {
      if (mark.alpha < 0.01) continue;
      paint(mark.alpha, mark.colour);
      if (mark.kind === 'pixels') {
        const anchor = at(mark.x, mark.y);
        const [left, top] = [Math.round(anchor.x), Math.round(anchor.y)];
        for (const dot of mark.pixels) {
          context.globalAlpha = base * mark.alpha * (dot.alpha ?? 1);
          context.fillStyle = rgb(dot.colour);
          context.fillRect(left + dot.x * pixel, top + dot.y * pixel, pixel, pixel);
        }
        continue;
      }
      if (mark.kind === 'road') {
        if (!road) continue;
        const side = Math.ceil(road.cell);
        for (const dot of mark.pixels) {
          const { x, y } = road.at(mark.x + dot.x, mark.y + dot.y);
          context.globalAlpha = base * mark.alpha * (dot.alpha ?? 1);
          context.fillStyle = rgb(dot.colour);
          context.fillRect(Math.round(x), Math.round(y - road.cell / 2), side, side);
        }
        continue;
      }
      if (mark.kind === 'glow') {
        glow(context, at(mark.x, mark.y), mark.reach * pixel, mark.colour, base * mark.alpha);
        continue;
      }
      if (mark.kind === 'text') {
        write(mark.text, at(mark.x, mark.y), fontOf(pxOf(mark.size, geometry)), mark.align ?? 'left');
      } else if (mark.kind === 'heart') {
        const { x, y } = at(mark.x, mark.y);
        const pixel = Math.max(2, Math.round((mark.size * cell) / HEART[0].length));
        const [left, top] = [Math.round(x - 2.5 * pixel), Math.round(y - 2 * pixel)];
        HEART.forEach((line, row) => {
          [...line].forEach((on, column) => {
            if (on === 'x') context.fillRect(left + column * pixel, top + row * pixel, pixel, pixel);
          });
        });
      } else square(at(mark.x, mark.y), mark.size * cell);
    }
  },
});

export const keyX = (text: string, px: number, x: number, width: number, from = GUTTER): number => {
  const half = (text.length * px * MONO_ADVANCE) / 2;
  return Math.min(Math.max(x, from + half), width - GUTTER - half);
};

export const keysFrom = (world: World, row: number): number =>
  world.mobile ? (world.roadX(row) + 1) * world.cell + ROAD.band.narrow : GUTTER;

const keyLayer = ({ geometry, x: cx, y: cy, keysFrom: from }: View, key: StageKey, alpha: number): Layer => ({
  alpha,
  draw: (context) => {
    const px = pxOf('label', geometry);
    context.font = fontOf(px);
    tracked(context, px);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = rgb(MUTED_INK);
    key.lines.forEach((text, line) => {
      const x = keyX(text, px, cx, geometry.width, from);
      context.fillText(text.toUpperCase(), Math.round(x), cy + KEY_Y * geometry.unit + line * px * 2.2);
    });
  },
});

const ROAD = {
  band: { wide: 10, narrow: 8 },
  fades: 900,
  ahead: 0.26,
  stop: 0.5,
  shimmer: { strength: 0.06, along: 0.0075, speed: 1.43 },
} as const;

const roadLayer = (geometry: StageGeometry, walk: Walk, time: number): Layer => ({
  draw: (context) => {
    const { world, camera, headRow, alpha } = walk;
    if (!world.road) return;
    const { cell, roadX, rooms } = world;
    const band = ROAD.band[layoutOf(geometry.mobile)];
    const top = Math.max(world.road.start, Math.floor(camera - geometry.middle / cell) - 1);
    const bottom = Math.min(world.road.end, Math.ceil(camera + (geometry.height - geometry.middle) / cell) + 1);
    const square = (row: number, height: number) => {
      const { x, y } = worldOnScreen(walk, geometry, { x: roadX(row), y: row });
      context.fillRect(Math.round(x - band / 2), Math.round(y - height / 2), band, Math.ceil(height));
    };
    const { strength, along, speed } = ROAD.shimmer;
    for (let row = top; row <= bottom; row++) {
      const behind = (headRow - row) * cell;
      const walked = behind >= 0;
      const away = smooth(Math.abs(behind) / ROAD.fades);
      const wave = time ? strength * Math.sin(behind * along + time * speed) * 900 : 0;
      context.globalAlpha = alpha * (walked ? 1 - away * 0.92 : ROAD.ahead * (1 - away * 0.7));
      context.fillStyle = rgb(walked ? roadColour(Math.max(0, behind + wave)) : INK);
      square(row, cell);
    }
    for (const room of rooms) {
      if (!room || room.row <= headRow + 0.5 || room.row < top || room.row > bottom) continue;
      context.globalAlpha = alpha * ROAD.stop * (1 - smooth(((room.row - headRow) * cell) / ROAD.fades));
      context.fillStyle = rgb(INK);
      square(room.row, band);
    }
  },
});

const roomLayers = (view: View, stage: FrameStage, moment: StageMoment, alpha = 1): Layer[] => {
  const layers: Layer[] = [];
  if (stage.scenery) layers.push(marksLayer(view, stage.scenery(moment), alpha));
  if (stage.marks) layers.push(marksLayer(view, stage.marks(moment), alpha));
  return layers;
};

export const stageLayers = (
  { stages, frame, time, still }: StoryScene,
  geometry: StageGeometry,
  motion: StageMotion,
): Layer[] => {
  const {
    phases: { hop, arrive, action },
    x,
    walk,
  } = motion;
  if (!geometry.width || !geometry.height) return [];
  const current = stageAt(stages[frame], geometry.mobile);
  const previous = stageAt(stages[frame - 1], geometry.mobile);
  const layers: Layer[] = [];
  const roadOf = (index: number): RoadCells | undefined => {
    const room = walk?.world.rooms[index];
    if (!walk || !room) return undefined;
    const toward = room.side === 'left' ? -1 : 1;
    return {
      cell: walk.world.cell,
      at: (x, y) => {
        const row = room.row + y;
        const column = walk.world.roadX(row) + (toward > 0 ? x : -x - 1);
        return worldOnScreen(walk, geometry, { x: column, y: row });
      },
    };
  };
  const viewOf = (index: number): View => {
    const road = roadOf(index);
    const room = walk?.world.rooms[index];
    return {
      geometry,
      ...(walk && room ? { keysFrom: keysFrom(walk.world, room.row) } : {}),
      ...(roomOnScreen(motion, index, stages[index], geometry) ?? { x, y: geometry.middle }),
      ...(road ? { road } : {}),
    };
  };
  const headIn = (index: number) => {
    const row = walk?.world.rooms[index]?.row;
    return walk && row !== undefined ? walk.headRow - row : 0;
  };
  const view = viewOf(frame);
  const roadXIn = (index: number) => {
    const roadX = roadXInRoom(motion, index, stages[index], geometry);
    return roadX === undefined ? {} : { roadX };
  };
  const moment: StageMoment = {
    arrive,
    action,
    time: still ? 0 : time,
    head: headIn(frame),
    ...roadXIn(frame),
  };

  if (walk && walk.alpha > 0.01) layers.push(roadLayer(geometry, walk, still ? 0 : time));
  const leaving = 1 - smooth(hop / 0.6);
  if (previous && leaving > 0.01 && !still) {
    const before = viewOf(frame - 1);
    const settled = { arrive: 1, action: 1, time, head: headIn(frame - 1), ...roadXIn(frame - 1) };
    layers.push(...roomLayers(before, previous, settled, leaving));
    if (previous.key && previous.key !== current?.key) layers.push(keyLayer(before, previous.key, leaving));
  }
  if (current) {
    layers.push(...roomLayers(view, current, moment));
    const shown = smoother((arrive - 0.5) / 0.5);
    if (current.key && shown >= 0.02) layers.push(keyLayer(view, current.key, shown));
  }
  if (stageClears(current)) {
    const { width, height } = geometry;
    layers.push({
      alpha: smooth(hop),
      blend: 'destination-out',
      draw: (context) => {
        context.fillStyle = CORE;
        context.fillRect(0, 0, width, height);
      },
    });
  }
  return layers;
};
