import { css, type Rgb } from '../palette';
import { type EmblemPaint, emblemArt } from './emblems';
import { CARD, CARD_INKS, EMBLEM_VIEW, handleSize, type RoadCard, TANUKI_PATH, TANUKI_VIEW } from './yourCardFrame';

export interface CardFont {
  family: 'sans' | 'mono';
  size: number;
}

export interface Gradient {
  from: { x: number; y: number };
  to: { x: number; y: number };
  stops: readonly (readonly [number, string])[];
}

export type Paint = string | Gradient;

export type RoadCardDraw =
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      fill: Paint;
      radius?: number;
      stroke?: string;
    }
  | { kind: 'text'; text: string; x: number; y: number; font: CardFont; colour: string; spacing: number; fit?: number }
  | { kind: 'path'; d: string; x: number; y: number; scale: number; fill: Paint; alpha?: number }
  | { kind: 'stamp'; x: number; y: number; size: number; year: string };

export interface RoadCardDrawing {
  width: number;
  height: number;
  draws: RoadCardDraw[];
}

const STANDING = { width: 840, margin: 72 } as const;
const LANDSCAPE = { unit: 7, margin: 28 } as const;
const LINE = 1.2;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const paintOf = (paint: EmblemPaint): Paint =>
  'stops' in paint
    ? { from: paint.from, to: paint.to, stops: paint.stops.map(([offset, colour]) => [offset, css(colour)] as const) }
    : css(paint as Rgb);

// CSS sizes an angled gradient's line to reach the box's far corners.
const angled = ({ x, y, width, height }: Box, degrees: number): Gradient['from' | 'to'][] => {
  const turn = (degrees * Math.PI) / 180;
  const [dx, dy] = [Math.sin(turn), -Math.cos(turn)];
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  const [cx, cy] = [x + width / 2, y + height / 2];
  return [
    { x: cx - dx * half, y: cy - dy * half },
    { x: cx + dx * half, y: cy + dy * half },
  ];
};

const body = (box: Box, unit: number): RoadCardDraw => {
  const [from, to] = angled(box, CARD.body.angle);
  return {
    kind: 'rect',
    ...box,
    radius: CARD.radius * unit,
    fill: { from, to, stops: CARD_INKS.body },
    stroke: CARD_INKS.edge,
  };
};

const text = (value: string, x: number, middle: number, font: CardFont, colour: string, spacing = 0, fit?: number) =>
  ({ kind: 'text', text: value, x, y: middle, font, colour, spacing: spacing * font.size, fit }) as const;

const header = (x: number, right: number, y: number, unit: number): RoadCardDraw[] => {
  const icon = CARD.header.icon * unit;
  const scale = icon / TANUKI_VIEW.width;
  return [
    text(
      'BUILDER',
      x,
      y + icon / 2,
      { family: 'mono', size: CARD.header.size * unit },
      CARD_INKS.header,
      CARD.header.spacing,
    ),
    {
      kind: 'path',
      d: TANUKI_PATH,
      x: right - icon - TANUKI_VIEW.x * scale,
      y: y - TANUKI_VIEW.y * scale,
      scale,
      fill: CARD_INKS.text,
    },
  ];
};

const art = (card: RoadCard, box: Box, unit: number, year: string): RoadCardDraw[] => {
  const frame: RoadCardDraw = {
    kind: 'rect',
    ...box,
    radius: CARD.art.radius * unit,
    fill: CARD_INKS.art,
    stroke: CARD_INKS.artEdge,
  };
  const stamp: RoadCardDraw = {
    kind: 'stamp',
    x: box.x + box.width - (CARD.stamp.width / 2 + CARD.stamp.right) * unit,
    y: box.y + box.height - (CARD.stamp.width / 2 + CARD.stamp.bottom) * unit,
    size: CARD.stamp.width * unit,
    year,
  };
  if (!card.archetype) {
    const size = box.height * CARD.art.tanuki;
    const scale = size / TANUKI_VIEW.height;
    return [
      frame,
      {
        kind: 'path',
        d: TANUKI_PATH,
        x: box.x + (box.width - TANUKI_VIEW.width * scale) / 2 - TANUKI_VIEW.x * scale,
        y: box.y + (box.height - size) / 2 - TANUKI_VIEW.y * scale,
        scale,
        fill: CARD_INKS.text,
        alpha: CARD.art.faint,
      },
      stamp,
    ];
  }
  const pixel = box.width / EMBLEM_VIEW.width;
  const x = box.x - EMBLEM_VIEW.x * pixel;
  const y = box.y - EMBLEM_VIEW.y * pixel;
  return [
    frame,
    ...emblemArt(card.archetype).map(
      ({ d, paint, alpha }): RoadCardDraw => ({ kind: 'path', d, x, y, scale: pixel, fill: paintOf(paint), alpha }),
    ),
    stamp,
  ];
};

const named = (card: RoadCard, x: number, width: number, y: number, unit: number, room = width) => {
  const handle = handleSize(card.handle) * unit;
  const draws: RoadCardDraw[] = [
    text(card.handle, x, y + handle / 2, { family: 'sans', size: handle }, CARD_INKS.text, CARD.handle.spacing, room),
  ];
  let bottom = y + handle;
  if (card.title) {
    const size = CARD.type.size * unit;
    const top = bottom + CARD.type.above * unit;
    draws.push(
      text(
        card.title.toUpperCase(),
        x,
        top + (size * LINE) / 2,
        { family: 'mono', size },
        CARD_INKS.type,
        CARD.type.spacing,
        width,
      ),
    );
    bottom = top + size * LINE;
  }
  return { draws, bottom };
};

const statsHeight = (card: RoadCard, columns: number, unit: number) => {
  const rows = Math.ceil(card.stats.length / columns);
  const row = (CARD.stats.value + CARD.stats.gap + CARD.stats.label * LINE) * unit;
  return rows > 0 ? rows * row + (rows - 1) * CARD.stats.rowGap * unit : 0;
};

const stats = (card: RoadCard, x: number, width: number, y: number, columns: number, unit: number) => {
  const gap = CARD.stats.columnGap * unit;
  const column = (width - (columns - 1) * gap) / columns;
  const [value, label] = [CARD.stats.value * unit, CARD.stats.label * unit];
  const row = value + CARD.stats.gap * unit + label * LINE + CARD.stats.rowGap * unit;
  return card.stats.flatMap(({ value: figure, label: says }, index): RoadCardDraw[] => {
    const left = x + (index % columns) * (column + gap);
    const top = y + Math.floor(index / columns) * row;
    return [
      text(figure, left, top + value / 2, { family: 'sans', size: value }, CARD_INKS.text, 0, column),
      text(
        says,
        left,
        top + value + CARD.stats.gap * unit + (label * LINE) / 2,
        { family: 'mono', size: label },
        CARD_INKS.label,
        0,
        column,
      ),
    ];
  });
};

export const roadCardDrawing = (card: RoadCard, year: string): RoadCardDrawing => {
  const { width, margin } = STANDING;
  const unit = width / 100;
  const pad = CARD.pad * unit;
  const [x, right] = [margin + pad, margin + width - pad];
  const content = right - x;
  const draws = header(x, right, margin + pad, unit);
  const artTop = margin + pad + (CARD.header.icon + CARD.header.below) * unit;
  const artBox = { x, y: artTop, width: content, height: content * CARD.art.aspect };
  const clear = content - (CARD.stamp.width + CARD.stamp.right) * unit;
  const name = named(card, x, content, artBox.y + artBox.height + CARD.handle.above * unit, unit, clear);
  const statsTop = name.bottom + CARD.stats.above * unit;
  const height = statsTop + statsHeight(card, CARD.stats.columns, unit) + pad - margin;
  return {
    width: width + 2 * margin,
    height: height + 2 * margin,
    draws: [
      body({ x: margin, y: margin, width, height }, unit),
      ...draws,
      ...name.draws,
      ...stats(card, x, content, statsTop, CARD.stats.columns, unit),
      ...art(card, artBox, unit, year),
    ],
  };
};

export const roadCardLandscape = (card: RoadCard, year: string, width: number, height: number): RoadCardDrawing => {
  const { unit, margin } = LANDSCAPE;
  const pad = CARD.pad * unit;
  const box = { x: margin, y: margin, width: width - 2 * margin, height: height - 2 * margin };
  const artHeight = box.height - 2 * pad;
  const artBox = { x: box.x + pad, y: box.y + pad, width: artHeight / CARD.art.aspect, height: artHeight };
  const x = artBox.x + artBox.width + CARD.landscape.gap * unit;
  const right = box.x + box.width - pad;
  const name = named(card, x, right - x, artBox.y + (CARD.header.icon + CARD.handle.above) * unit, unit);
  const columns = CARD.landscape.columns;
  return {
    width,
    height,
    draws: [
      body(box, unit),
      ...header(x, right, artBox.y, unit),
      ...name.draws,
      ...stats(card, x, right - x, artBox.y + artBox.height - statsHeight(card, columns, unit), columns, unit),
      ...art(card, artBox, unit, year),
    ],
  };
};
