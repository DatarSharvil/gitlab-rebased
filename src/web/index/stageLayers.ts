import { campfirePixels } from './campfire';
import { threshold } from './ground';
import { HEARTH_GLOW, HEARTH_RISE, type Hearth, hearthFlicker, hearthOf } from './hearth';
import {
  BG,
  css,
  HOT,
  INK,
  MONO,
  MUTED_INK,
  mix,
  ORANGE,
  PEACH,
  PINK,
  type Rgb,
  TANUKI_ORANGE,
  WHITE,
} from './palette';
import { roadColour, roadLevel, roomAt, SPAN } from './road';
import { type Sprite, spritePixel, spritePixels, spriteSize } from './sprites';
import {
  artPixel,
  CELL,
  type FrameStage,
  type GridPoint,
  type StageGeometry,
  type StageKey,
  type StageMark,
  type StageMoment,
  type StageView,
  smooth,
  smoother,
  stageClears,
  stageView,
  type TextMark,
  type TextSize,
} from './stage';
import { type LeadState, RING_SIZE, roomOffset, type StageMotion, type Walk } from './stageTween';
import type { CanvasOf, Layer, StoryScene } from './storyPainter';

const CORE = css(BG);
const WHITE_INK = css(WHITE);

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

const TYPE: Record<TextSize, readonly [wide: number, narrow: number]> = { label: [11, 9], caption: [10, 8] };
const LINE: readonly [wide: number, narrow: number] = [0.4, 0.65];
const TRACKING = 0.14;
const MONO_ADVANCE = 0.6 + TRACKING;
const BESIDE = { gap: 7, drop: 4, shortest: 4 };
const REACH = { least: 16, beyond: 8 };
const RING_DOT = { size: 2, every: 12 };
const TICK = { size: 5, above: 2.5, baseline: 0.35, apart: 6 };

const DISC_STEP = 2;
const HEART = ['.x.x.', 'xxxxx', '.xxx.', '..x..'];

const block = (context: CanvasRenderingContext2D, x: number, y: number, size: number) => {
  const side = Math.max(1, Math.round(size));
  context.fillRect(Math.round(x - side / 2), Math.round(y - side / 2), side, side);
};

const framed = (context: CanvasRenderingContext2D, x: number, y: number, size: number) => {
  const side = Math.max(2, Math.round(size));
  context.lineWidth = 1;
  context.strokeRect(Math.round(x - side / 2) + 0.5, Math.round(y - side / 2) + 0.5, side - 1, side - 1);
};

const disc = (context: CanvasRenderingContext2D, x: number, y: number, diameter: number) => {
  const radius = diameter / 2;
  const rows = Math.max(1, Math.ceil(radius / DISC_STEP));
  const [cx, cy] = [Math.round(x), Math.round(y)];
  for (let row = -rows; row < rows; row++) {
    const middle = (row + 0.5) * DISC_STEP;
    const half = Math.round(Math.sqrt(Math.max(0, radius * radius - middle * middle)) / DISC_STEP) * DISC_STEP;
    if (half > 0) context.fillRect(cx - half, cy + row * DISC_STEP, half * 2, DISC_STEP);
  }
};

const sun = (
  context: CanvasRenderingContext2D,
  { x, y }: GridPoint,
  radius: number,
  { width, horizon }: { width: number; horizon: number },
  alpha: number,
) => {
  const pixel = Math.max(2, Math.round(radius / 5));
  const reach = Math.ceil((radius * 2.4) / pixel);
  const [cx, cy] = [Math.round(x), Math.round(y)];
  context.save();
  context.beginPath();
  context.rect(0, 0, width, Math.round(horizon));
  context.clip();
  for (let row = -reach; row <= reach; row++) {
    for (let column = -reach; column <= reach; column++) {
      const d = Math.hypot(column, row) * pixel;
      let colour: Rgb;
      if (d <= radius) colour = d < radius * 0.45 ? HOT : d < radius * 0.75 ? PEACH : ORANGE;
      else {
        const glow = 1 - (d - radius) / (radius * 1.4);
        if (glow <= 0 || glow * 0.55 < threshold(column + reach, row + reach)) continue;
        context.globalAlpha = alpha * 0.45 * glow;
        context.fillStyle = rgb(mix(PINK, PEACH, glow));
        context.fillRect(cx + column * pixel, cy + row * pixel, pixel, pixel);
        continue;
      }
      context.globalAlpha = alpha;
      context.fillStyle = rgb(colour);
      context.fillRect(cx + column * pixel, cy + row * pixel, pixel, pixel);
    }
  }
  context.restore();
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

const MOST_SPRITES = 2000;

type DrawSprite = (
  context: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
  size: number,
  colour: Rgb,
) => void;

const spriteDrawer = (canvasOf: CanvasOf): DrawSprite => {
  const drawn = new Map<string, HTMLCanvasElement | null>();
  return (context, sprite, x, y, size, colour) => {
    const pixel = spritePixel(sprite, size);
    const { width, height } = spriteSize(sprite);
    const key = `${sprite}|${pixel}|${rgb(colour)}`;
    let image = drawn.get(key);
    if (image === undefined) {
      const canvas = canvasOf(width * pixel, height * pixel);
      const tile = canvas.getContext('2d');
      if (tile) {
        for (const { x: column, y: row, ink } of spritePixels(sprite, colour)) {
          tile.fillStyle = rgb(ink);
          tile.fillRect(column * pixel, row * pixel, pixel, pixel);
        }
      }
      image = tile ? canvas : null;
      if (drawn.size >= MOST_SPRITES) drawn.clear();
      drawn.set(key, image);
    }
    if (image) context.drawImage(image, Math.round(x - (width * pixel) / 2), Math.round(y - (height * pixel) / 2));
  };
};

const sized = (pair: readonly [wide: number, narrow: number], { mobile }: StageGeometry) => pair[mobile ? 1 : 0];

const pxOf = (size: TextSize, geometry: StageGeometry) => sized(TYPE[size], geometry);

const fontOf = (px: number, weight = 400) => `${weight} ${px}px ${MONO}`;

type View = { geometry: StageGeometry; x: number };

type Tick = Extract<StageMark, { kind: 'tick' }>;

const fitted = (name: string, suffix: string, chars: number): string => {
  if (name.length + suffix.length <= chars) return name + suffix;
  const room = chars - suffix.length;
  if (room >= 4) return `${name.slice(0, room - 1)}…${suffix}`;
  if (suffix) return fitted(name, '', chars);
  return `${name.slice(0, Math.max(2, chars - 1))}…`;
};

const textAt = (mark: TextMark, room: StageView, geometry: StageGeometry) => {
  const px = pxOf(mark.size, geometry);
  const font = fontOf(px, mark.weight);
  const y = mark.y + (mark.lines ?? 0) * sized(LINE, geometry);
  if (!mark.beside) return { text: mark.text, x: mark.x, y, align: mark.align ?? 'left', font };
  const char = (px * MONO_ADVANCE) / room.unit;
  const gap = (mark.beside.size * CELL) / 2 + BESIDE.gap / room.unit;
  const space = { right: room.right - (mark.x + gap), left: mark.x - gap - room.left };
  const outward = mark.x >= 0 ? 'right' : 'left';
  const side = space[outward] >= BESIDE.shortest * char ? outward : outward === 'right' ? 'left' : 'right';
  return {
    text: fitted(mark.text, mark.beside.suffix ?? '', Math.floor(space[side] / char)),
    x: side === 'right' ? mark.x + gap : mark.x - gap,
    y: y + BESIDE.drop / room.unit,
    align: side === 'right' ? ('left' as const) : ('right' as const),
    font,
  };
};

const labelsShown = (ticks: readonly Tick[], px: number, unit: number) => {
  const width = (index: number) => (ticks[index]?.text.length ?? 0) * px * MONO_ADVANCE;
  const clears = (from: number, to: number) =>
    ((ticks[to]?.x ?? 0) - (ticks[from]?.x ?? 0)) * unit >= (width(from) + width(to)) / 2 + TICK.apart;
  const shown = [0];
  const last = ticks.length - 1;
  for (let index = 1; index < last; index++) {
    if (clears(shown.at(-1) ?? 0, index)) shown.push(index);
  }
  while (shown.length > 1 && !clears(shown.at(-1) ?? 0, last)) shown.pop();
  if (last > 0) shown.push(last);
  return new Set(shown.map((index) => ticks[index]));
};

const hoveredOf = (marks: readonly StageMark[], { pointer }: StageView, { unit, cell }: StageGeometry) => {
  if (!pointer) return undefined;
  let hovered: number | undefined;
  let nearest = Number.POSITIVE_INFINITY;
  for (const mark of marks) {
    if (!('hover' in mark) || mark.hover === undefined) continue;
    const distance = Math.hypot(pointer.x - mark.x, pointer.y - mark.y) * unit;
    if (distance < Math.max(REACH.least, (mark.size * cell) / 2 + REACH.beyond) && distance < nearest) {
      nearest = distance;
      hovered = mark.hover;
    }
  }
  return hovered;
};

const tracked = (context: CanvasRenderingContext2D, px: number) => {
  if ('letterSpacing' in context) context.letterSpacing = `${Math.round(px * TRACKING * 10) / 10}px`;
};

const marksLayer = (
  { geometry, x: cx }: View,
  room: StageView,
  marks: readonly StageMark[],
  drawSprite: DrawSprite,
  alpha = 1,
): Layer => ({
  alpha,
  draw: (context) => {
    const { unit, middle, cell } = geometry;
    const at = (x: number, y: number) => ({ x: cx + x * unit, y: middle + y * unit });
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
    const tickPx = pxOf('label', geometry);
    const shown = labelsShown(
      marks.filter((mark) => mark.kind === 'tick'),
      tickPx,
      unit,
    );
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
      if (mark.kind === 'glow') {
        glow(context, at(mark.x, mark.y), mark.reach * pixel, mark.colour, base * mark.alpha);
        continue;
      }
      if (mark.kind === 'tick') {
        square(at(mark.x, mark.y - (tickPx + TICK.above) / unit), TICK.size);
        if (shown.has(mark)) {
          const font = fontOf(tickPx, mark.weight);
          write(mark.text, at(mark.x, mark.y + (tickPx * TICK.baseline) / unit), font, 'center');
        }
      } else if (mark.kind === 'text') {
        const { text, x, y, font, align } = textAt(mark, room, geometry);
        write(text, at(x, y), font, align);
      } else if (mark.kind === 'ring') {
        const dots = Math.max(24, Math.round((2 * Math.PI * mark.radius * unit) / RING_DOT.every));
        for (let dot = 0; dot < dots; dot++) {
          const angle = (dot / dots) * 2 * Math.PI + mark.turn;
          square(at(mark.x + Math.cos(angle) * mark.radius, mark.y + Math.sin(angle) * mark.radius), RING_DOT.size);
        }
      } else if (mark.kind === 'outline') {
        const { x, y } = at(mark.x, mark.y);
        context.strokeStyle = rgb(mark.colour);
        framed(context, x, y, mark.size * cell);
      } else if (mark.kind === 'sun') {
        if (geometry.mobile) continue;
        const horizon = at(0, mark.horizon).y;
        sun(context, at(mark.x, mark.y), mark.radius * unit, { width: geometry.width, horizon }, base * mark.alpha);
      } else if (mark.kind === 'heart') {
        const { x, y } = at(mark.x, mark.y);
        const pixel = Math.max(2, Math.round((mark.size * cell) / HEART[0].length));
        const [left, top] = [Math.round(x - 2.5 * pixel), Math.round(y - 2 * pixel)];
        HEART.forEach((line, row) => {
          [...line].forEach((on, column) => {
            if (on === 'x') context.fillRect(left + column * pixel, top + row * pixel, pixel, pixel);
          });
        });
      } else if (mark.kind === 'circle') {
        const { x, y } = at(mark.x, mark.y);
        disc(context, x, y, mark.size * cell);
      } else if (mark.kind === 'sprite') {
        const { x, y } = at(mark.x, mark.y);
        drawSprite(context, mark.sprite, x, y, mark.size * cell, mark.colour);
      } else square(at(mark.x, mark.y), mark.size * cell);
    }
  },
});

const keyLayer = ({ geometry, x: cx }: View, key: StageKey, alpha: number): Layer => ({
  alpha,
  draw: (context) => {
    const px = pxOf('label', geometry);
    context.font = fontOf(px);
    tracked(context, px);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = rgb(MUTED_INK);
    key.lines.forEach((text, line) => {
      context.fillText(text.toUpperCase(), Math.round(cx), geometry.middle + key.y * geometry.unit + line * px * 2.2);
    });
  },
});

export const leadLayer = ({ geometry, x: cx }: View, lead: LeadState, still: boolean): Layer => ({
  draw: (context) => {
    const x = cx + lead.x * geometry.unit;
    const y = geometry.middle + lead.y * geometry.unit;
    const size = lead.size * geometry.cell;
    context.globalAlpha = lead.alpha;
    context.fillStyle = rgb(lead.colour);
    block(context, x, y, size);
    context.fillStyle = lead.core ? rgb(lead.core) : CORE;
    block(context, x, y, size * 0.3);
    context.strokeStyle = lead.ringColour ? rgb(lead.ringColour) : WHITE_INK;
    context.globalAlpha = lead.ring * lead.alpha;
    framed(context, x, y, RING_SIZE * geometry.cell);
    if (lead.pulse && !still) {
      context.globalAlpha = lead.pulse.alpha * lead.alpha;
      framed(context, x, y, lead.pulse.size * geometry.cell);
    }
  },
});

const ROAD = {
  band: [10, 8],
  column: [4, 3],
  fades: 900,
  ahead: 0.26,
  stop: 0.5,
  shimmer: { strength: 0.06, along: 0.0075, speed: 1.43 },
} as const;

const roadLayer = ({ geometry, x: cx }: View, walk: Walk, time: number): Layer => ({
  draw: (context) => {
    const { unit, middle, width } = geometry;
    const band = sized(ROAD.band, geometry);
    const column = sized(ROAD.column, geometry);
    const screenOf = (world: number) => cx + (world - walk.camera) * unit;
    const headX = screenOf(walk.walker);
    const levelAt = (left: number) => {
      const world = walk.camera + (left + column / 2 - cx) / unit;
      return Math.round(middle + roadLevel(walk.roads, world) * unit - band / 2);
    };
    const { strength, along, speed } = ROAD.shimmer;
    let previous: number | undefined;
    for (let left = Math.floor((cx % column) - column); left < width; left += column) {
      const top = levelAt(left);
      const behind = headX - (left + column / 2);
      const walked = behind >= 0;
      const away = smooth(Math.abs(behind) / ROAD.fades);
      const wave = time ? strength * Math.sin(behind * along + time * speed) * 900 : 0;
      context.globalAlpha = walk.alpha * (walked ? 1 - away * 0.92 : ROAD.ahead * (1 - away * 0.7));
      context.fillStyle = rgb(walked ? roadColour(Math.max(0, behind + wave)) : INK);
      context.fillRect(left, top, column, band);
      if (previous !== undefined && previous !== top) {
        context.fillRect(left, Math.min(previous, top), band, Math.abs(previous - top) + band);
      }
      previous = top;
    }
    const first = roomAt(walk.camera - cx / unit);
    const last = roomAt(walk.camera + (width - cx) / unit);
    for (let room = first; room <= last; room++) {
      if (walk.roads[room] === undefined || room * SPAN <= walk.walker + 0.5) continue;
      const stop = screenOf(room * SPAN);
      context.globalAlpha = walk.alpha * ROAD.stop * (1 - smooth((stop - headX) / ROAD.fades));
      context.fillStyle = rgb(INK);
      context.fillRect(Math.round(stop - band / 2), levelAt(stop - column / 2), band, band);
    }
  },
});

const hearthLayer = (hearth: Hearth, time: number, still: boolean): Layer => ({
  alpha: hearth.alpha,
  draw: (context) => {
    const base = context.globalAlpha;
    const [left, top] = [Math.round(hearth.x), Math.round(hearth.y)];
    const lift = { x: left, y: top - HEARTH_RISE * hearth.pixel };
    glow(context, lift, HEARTH_GLOW * hearth.pixel, TANUKI_ORANGE, base * hearthFlicker(time));
    for (const dot of campfirePixels(time, still)) {
      const size = dot.ember ? hearth.spark : hearth.pixel;
      context.globalAlpha = base * dot.alpha;
      context.fillStyle = rgb(dot.colour);
      context.fillRect(left + dot.x * hearth.pixel, top + dot.y * hearth.pixel, size, size);
    }
  },
});

const roomLayers = (
  view: View,
  room: StageView,
  stage: FrameStage,
  moment: StageMoment,
  drawSprite: DrawSprite,
  alpha = 1,
): Layer[] => {
  const layers: Layer[] = [];
  if (stage.scenery) layers.push(marksLayer(view, room, stage.scenery(moment), drawSprite, alpha));
  if (stage.marks) {
    const marks = stage.marks(moment);
    const hovered = alpha === 1 ? hoveredOf(marks, room, view.geometry) : undefined;
    const shown = hovered === undefined ? marks : stage.marks({ ...moment, hovered });
    layers.push(marksLayer(view, room, shown, drawSprite, alpha));
  }
  return layers;
};

export const stageLayers = (canvasOf: CanvasOf) => {
  const drawSprite = spriteDrawer(canvasOf);

  return (
    { stages, frame, time, still, pointer }: StoryScene,
    geometry: StageGeometry,
    { phases: { hop, arrive, action }, x, walk }: StageMotion,
  ): Layer[] => {
    const current = stages[frame];
    const previous = stages[frame - 1];
    const layers: Layer[] = [];
    const roomX = (index: number) => x + roomOffset(walk, index) * geometry.unit;
    const view: View = { geometry, x: roomX(frame) };
    const walker = walk ? walk.walker - frame * SPAN : 0;
    const moment: StageMoment = { arrive, action, time: still ? 0 : time, walker };

    if (walk) layers.push(roadLayer({ geometry, x }, walk, still ? 0 : time));
    const leaving = 1 - smooth(hop / 0.6);
    if (previous && leaving > 0.01 && !still) {
      const before: View = { geometry, x: roomX(frame - 1) };
      const room = stageView(geometry, geometry.width, before.x, previous.side);
      const settled = { arrive: 1, action: 1, time, walker: walker + SPAN };
      layers.push(...roomLayers(before, room, previous, settled, drawSprite, leaving));
      if (previous.key && previous.key !== current?.key) layers.push(keyLayer(before, previous.key, leaving));
    }
    if (current) {
      const room = stageView(geometry, geometry.width, view.x, current.side, pointer);
      layers.push(...roomLayers(view, room, current, moment, drawSprite));
      const shown = smoother((arrive - 0.5) / 0.5);
      if (current.key && shown >= 0.02) layers.push(keyLayer(view, current.key, shown));
    }
    const hearth = hearthOf(stages, frame, { hop, arrive }, geometry, view.x);
    if (hearth) layers.push(hearthLayer(hearth, still ? 0 : time, still));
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
};
