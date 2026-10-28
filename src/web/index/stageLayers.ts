import { campfireAlpha, campfirePixels, FIRE_ROWS } from './campfire';
import { besideEyebrow } from './frames/coverStage';
import { threshold } from './ground';
import { BG, css, HOT, MONO, MUTED_INK, mix, ORANGE, PEACH, PINK, type Rgb, WHITE } from './palette';
import { roadPixels } from './road';
import { type Sprite, spriteForm, spritePixel, spritePixels, spriteSize } from './sprites';
import {
  breath,
  CELL,
  type CellTarget,
  type GridPoint,
  GUTTER,
  lerp,
  type StageGeometry,
  type StageKey,
  type StageMark,
  type StageMoment,
  type StageView,
  smooth,
  smoother,
  stageClears,
  stageHaste,
  stagePulses,
  stageView,
  type TextMark,
  type TextSize,
} from './stage';
import { rng } from './stageLayouts';
import { blendCells, type LeadState, RING_SIZE, type StageMotion, threadOf } from './stageTween';
import type { CanvasOf, Layer, Settled, StoryScene } from './storyPainter';

const CORE = css(BG);
const WHITE_INK = css(WHITE);
const GRAIN_TILE = 32;
const GRAIN_ALPHA = 0.42;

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
const MONO_ADVANCE = 0.6;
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

const SMALLEST_SPRITE = 6;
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

const grainOf = (canvasOf: CanvasOf, context: CanvasRenderingContext2D) => {
  const tile = canvasOf(GRAIN_TILE, GRAIN_TILE);
  const tileContext = tile.getContext('2d');
  if (!tileContext) return null;
  const image = tileContext.createImageData(GRAIN_TILE, GRAIN_TILE);
  const draw = rng(31);
  for (let index = 0; index < image.data.length; index += 4) {
    const value = draw();
    const light = value < 0.5;
    image.data.fill(light ? 255 : 0, index, index + 3);
    image.data[index + 3] = light ? Math.floor(value * 2 * 150) : Math.floor((value - 0.5) * 2 * 120);
  }
  tileContext.putImageData(image, 0, 0);
  return context.createPattern(tile, 'repeat');
};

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

const marksLayer = (
  { geometry, x: cx }: View,
  room: StageView,
  marks: readonly StageMark[],
  drawSprite: DrawSprite,
  squares?: Sprite,
): Layer => ({
  draw: (context) => {
    const { unit, middle, cell } = geometry;
    const at = (x: number, y: number) => ({ x: cx + x * unit, y: middle + y * unit });
    const paint = (alpha: number, colour: Rgb) => {
      context.globalAlpha = alpha;
      context.fillStyle = rgb(colour);
    };
    const square = ({ x, y }: GridPoint, size: number) => block(context, x, y, size);
    const write = (text: string, { x, y }: GridPoint, font: string, align: CanvasTextAlign) => {
      context.font = font;
      context.textAlign = align;
      context.textBaseline = 'alphabetic';
      context.fillText(text, x, y);
    };
    const tickPx = pxOf('label', geometry);
    const shown = labelsShown(
      marks.filter((mark) => mark.kind === 'tick'),
      tickPx,
      unit,
    );
    for (const mark of marks) {
      if (mark.alpha < 0.01) continue;
      paint(mark.alpha, mark.colour);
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
        sun(context, at(mark.x, mark.y), mark.radius * unit, { width: geometry.width, horizon }, mark.alpha);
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
      } else if (squares && mark.kind === 'square' && mark.size * cell >= SMALLEST_SPRITE) {
        const { x, y } = at(mark.x, mark.y);
        drawSprite(context, squares, x, y, mark.size * cell, mark.colour);
      } else square(at(mark.x, mark.y), mark.size * cell);
    }
  },
});

const keyLayer = ({ geometry, x: cx }: View, key: StageKey, alpha: number, drawSprite: DrawSprite): Layer => ({
  alpha,
  draw: (context) => {
    const px = pxOf('label', geometry);
    const left = geometry.mobile ? GUTTER : cx + (key.x ?? -8.4) * geometry.unit;
    context.font = fontOf(px);
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    key.lines.forEach(({ text, swatch }, line) => {
      const y = geometry.middle + key.y * geometry.unit + line * px * 2;
      let x = left;
      if (swatch) {
        context.fillStyle = rgb(swatch.colour);
        if (swatch.shape === 'circle') disc(context, x + px / 2, y, px);
        else if (swatch.shape === 'square') block(context, x + px / 2, y, px);
        else drawSprite(context, swatch.shape, x + px / 2, y, px * CELL * 1.4, swatch.colour);
        x += px + 8;
      }
      context.fillStyle = rgb(MUTED_INK);
      context.fillText(text, x, y);
    });
  },
});

export const leadLayer = ({ geometry, x: cx }: View, lead: LeadState, still: boolean): Layer => ({
  draw: (context) => {
    const at = (point: { x: number; y: number }) => ({
      x: cx + point.x * geometry.unit,
      y: geometry.middle + point.y * geometry.unit,
    });
    const { x, y } = at(lead);
    context.fillStyle = rgb(lead.colour);
    if (!still) {
      for (const ghost of lead.tail) {
        const tail = at(ghost);
        context.globalAlpha = ghost.alpha * lead.alpha;
        block(context, tail.x, tail.y, Math.max(3, ghost.size * geometry.cell));
      }
    }
    const size = lead.size * geometry.cell;
    context.globalAlpha = lead.alpha;
    block(context, x, y, size);
    context.fillStyle = CORE;
    block(context, x, y, size * 0.2);
    context.strokeStyle = WHITE_INK;
    context.globalAlpha = lead.ring * lead.alpha;
    framed(context, x, y, RING_SIZE * geometry.cell);
    if (lead.pulse && !still) {
      context.globalAlpha = lead.pulse.alpha * lead.alpha;
      framed(context, x, y, lead.pulse.size * geometry.cell);
    }
  },
});

const campfireLayer = (geometry: StageGeometry, alpha: number, time: number, still: boolean): Layer => ({
  draw: (context) => {
    const lead = besideEyebrow(geometry);
    const u = Math.max(2, Math.round(geometry.cell / 7));
    const x = Math.round(geometry.right + lead.x * geometry.unit) - Math.floor(u / 2);
    const y =
      Math.round(geometry.middle + lead.y * geometry.unit + (RING_SIZE * geometry.cell) / 2) + (FIRE_ROWS + 1) * u;
    for (const pixel of campfirePixels(time, still)) {
      context.globalAlpha = alpha * pixel.alpha;
      context.fillStyle = rgb(pixel.colour);
      context.fillRect(x + pixel.x * u, y + pixel.y * u, u, u);
    }
  },
});

const ROAD = { pixel: [3, 2], width: 2, brighten: 1.8 } as const;

const roadLayer = (
  { geometry, x: cx }: View,
  landings: StageMotion['landings'],
  frame: number,
  hop: number,
): Layer => ({
  draw: (context) => {
    const pixel = sized(ROAD.pixel, geometry);
    for (const { dots, alpha, current } of threadOf(landings, frame, hop, geometry.unit, pixel)) {
      const path = dots.map((dot) => ({ x: cx + dot.x * geometry.unit, y: geometry.middle + dot.y * geometry.unit }));
      context.globalAlpha = Math.min(1, current ? alpha * ROAD.brighten : alpha);
      for (const { x, y, colour } of roadPixels(path, pixel, !current)) {
        context.fillStyle = rgb(colour);
        context.fillRect(x, y, pixel * ROAD.width, pixel * ROAD.width);
      }
    }
  },
});

export const stageLayers = (canvasOf: CanvasOf) => {
  const placing: CellTarget[] = [];
  const blended: CellTarget[] = [];
  let trailX = new Float32Array(0);
  let trailY = new Float32Array(0);
  let speedX = new Float32Array(0);
  let speedY = new Float32Array(0);
  let primed = false;
  let grain: CanvasPattern | null | undefined;
  const drawSprite = spriteDrawer(canvasOf);

  const cellsLayer = (
    { geometry, x: cx }: View,
    cells: readonly CellTarget[],
    forms: ReturnType<typeof spriteForm>,
    still: boolean,
  ): Layer => ({
    draw: (context) => {
      if (trailX.length !== cells.length) {
        trailX = new Float32Array(cells.length);
        trailY = new Float32Array(cells.length);
        speedX = new Float32Array(cells.length);
        speedY = new Float32Array(cells.length);
        primed = false;
      }
      cells.forEach((cell, index) => {
        const x = cx + cell.x * geometry.unit;
        const y = geometry.middle + cell.y * geometry.unit;
        const size = geometry.cell * cell.scale;
        const jumped = !primed || Math.abs(x - (trailX[index] ?? x)) > 300 || Math.abs(y - (trailY[index] ?? y)) > 300;
        const vx = jumped ? 0 : lerp(speedX[index] ?? 0, x - (trailX[index] ?? x), 0.4);
        const vy = jumped ? 0 : lerp(speedY[index] ?? 0, y - (trailY[index] ?? y), 0.4);
        speedX[index] = vx;
        speedY[index] = vy;
        trailX[index] = x;
        trailY[index] = y;
        if (cell.alpha < 0.01 || size < 0.5) return;
        context.fillStyle = rgb(cell.colour);
        const speed = Math.hypot(vx, vy);
        if (!still && cell.alpha > 0.05 && speed > 0.7) {
          const ghosts = Math.min(4, 1 + Math.floor(speed / (geometry.cell * 0.16)));
          for (let ghost = 1; ghost <= ghosts; ghost++) {
            context.globalAlpha = cell.alpha * 0.24 * (1 - ghost / (ghosts + 1));
            block(context, x - vx * ghost * 2.2, y - vy * ghost * 2.2, size);
          }
        }
        const shown = size >= SMALLEST_SPRITE ? forms : [];
        const plain = 1 - shown.reduce((sum, { weight }) => sum + weight, 0);
        if (plain > 0.01) {
          context.globalAlpha = cell.alpha * plain;
          block(context, x, y, size);
          if (size > 6) {
            context.fillStyle = CORE;
            block(context, x, y, size * 0.2);
          }
        }
        for (const { sprite, weight } of shown) {
          context.globalAlpha = cell.alpha * weight;
          drawSprite(context, sprite, x, y, size, cell.colour);
        }
      });
      primed = true;
    },
  });

  const grainLayer = ({ geometry, x }: View): Layer => ({
    alpha: GRAIN_ALPHA,
    blend: 'source-atop',
    draw: (context) => {
      grain ??= grainOf(canvasOf, context);
      if (!grain) return;
      const reach = geometry.unit * 14.2 * 1.15;
      context.fillStyle = grain;
      context.fillRect(x - reach, geometry.middle - reach, reach * 2, reach * 2);
    },
  });

  return (
    { stages, frame, time, still, pointer }: StoryScene,
    geometry: StageGeometry,
    { phases: { hop, arrive, action }, x, landings, lead }: StageMotion,
    { cells: settled, faded }: Settled,
  ): Layer[] => {
    const current = stages[frame];
    const previous = stages[frame - 1];
    const view: View = { geometry, x };
    const layers: Layer[] = [];

    const room = stageView(geometry, geometry.width, x, current?.side ?? 'right', pointer);
    const moment: StageMoment = { arrive, action, time: still ? 0 : time };
    layers.push(roadLayer(view, landings, frame, hop));
    if (current?.scenery) layers.push(marksLayer(view, room, current.scenery(moment), drawSprite));
    current?.place(action, placing, still ? undefined : time);
    const target = current ? placing : faded[frame - 1];
    if (target) {
      const cells = blendCells(settled[frame - 1], target, arrive, blended, stageHaste(current));
      layers.push(cellsLayer(view, cells, spriteForm(previous?.sprite, current?.sprite, arrive), still));
    }
    if (target?.length && !current?.sprite) layers.push(grainLayer(view));
    if (current?.marks) {
      const marks = current.marks(moment);
      const hovered = hoveredOf(marks, room, geometry);
      const shownMarks = hovered === undefined ? marks : current.marks({ ...moment, hovered });
      layers.push(marksLayer(view, room, shownMarks, drawSprite, current.sprite));
    }
    const shown = smoother((arrive - 0.5) / 0.5);
    if (current?.key && shown >= 0.02) layers.push(keyLayer(view, current.key, shown, drawSprite));
    const leaving = 1 - smooth(arrive / 0.35);
    if (previous?.key && previous.key !== current?.key && leaving >= 0.02) {
      layers.push(keyLayer(view, previous.key, leaving, drawSprite));
    }
    const burning = campfireAlpha(stages, frame, { hop, arrive, action });
    if (burning > 0.01) layers.push(campfireLayer(geometry, burning, time, still));
    const depth = still ? 0 : stagePulses(current) ? 1 : stagePulses(previous) ? 1 - smooth(hop) : 0;
    const swell = 1 + (breath(time) - 1) * depth;
    if (lead && lead.alpha > 0.01) layers.push(leadLayer(view, { ...lead, size: lead.size * swell }, still));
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
