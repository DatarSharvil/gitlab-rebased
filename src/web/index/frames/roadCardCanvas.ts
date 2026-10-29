import { BG, css, LAVENDER, MONO, mix, TANUKI_ORANGE } from '../palette';
import { SCENE_INKS } from './builderScene';
import {
  BARCODE_WIDTH,
  CARD_GLYPHS,
  CARD_SCENE,
  handleSize,
  type RoadCard,
  TANUKI_PATH,
  TANUKI_VIEW,
} from './yourCardFrame';

const NIGHT = SCENE_INKS[0] ?? LAVENDER;
const INKS = {
  ground: css(BG),
  card: css(LAVENDER),
  print: css(mix(LAVENDER, NIGHT, 0.55)),
  edge: css(mix(LAVENDER, NIGHT, 0.3)),
  panel: css(NIGHT),
  outline: css(mix(LAVENDER, [255, 255, 255], 0.35)),
  rule: css(mix(LAVENDER, NIGHT, 0.6)),
  orange: css(TANUKI_ORANGE),
  rim: '#1b1a22',
  white: '#fff',
} as const;

const SANS = "'GitLab Sans', system-ui, sans-serif";
const WIDTH = 840;
const MARGIN = 72;
const CQ = WIDTH / 100;
const LINE = 1.2;

const PAD = { top: 5.5, left: 7.5, right: 7 } as const;
const PANEL = { border: 0.8, pad: 3.6, foot: 2, radius: 5, ring: 0.5 } as const;
const PRINT = { size: 2.1, gap: 2.6, spacing: 0.12 } as const;
const BARCODE = { width: 47, height: 5.6, gap: 0.8, digits: 1.9 } as const;
const LEDGER = { width: 15, height: 7.4 } as const;
const LEDGER_VIEW = { width: 25, height: 19 } as const;
const NAME = { above: 1.2, below: 2, gap: 1.6, tanuki: 7, sparkle: 3.4, stroke: 0.28 } as const;
const SCENE = { border: 0.45 } as const;
const KPI = { inset: 2.4, padX: 2, padTop: 1.2, padBottom: 1.4, gap: 1.6, tag: 1.6, figure: 7, label: 1.85 } as const;
const TITLE = { above: 3.6, size: 4.9, glyph: 6.6 } as const;
const STATS = { above: 2.4, padTop: 2.2, padX: 2, padBottom: 1.4, value: 4.6, label: 1.75, gap: 1.2 } as const;
const FOOT = { above: 3, below: 3.6, slot: { width: 40, height: 3.4, gap: 7, border: 0.5 } } as const;
const TAB = { at: 0.34, left: -2.2, width: 4.4, height: 13, border: 0.6, radius: 1.2 } as const;
const NOTCH = { at: 0.37, width: 2.4, height: 11 } as const;
const CORNER = { across: 0.76, down: 11, radius: 2.4 } as const;
const SPARKLE_PATH = 'M5 0L5.8 4.2L10 5L5.8 5.8L5 10L4.2 5.8L0 5L4.2 4.2Z';
const LEDGER_DASHES = [0, 1, 2].flatMap((column) => [0, 1, 2, 3, 4].map((row) => [column * 9, row * 4] as const));

export interface CardFont {
  family: 'sans' | 'mono';
  weight: 400 | 600 | 700;
  size: number;
}

export type Measure = (text: string, font: CardFont, spacing: number) => number;

export type RoadCardDraw =
  | {
      kind: 'card';
      x: number;
      y: number;
      width: number;
      height: number;
      corner: { across: number; down: number };
      radius: number;
      fill: string;
      edge: string;
      line: number;
    }
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      fill?: string;
      stroke?: string;
      line?: number;
      radius?: number;
    }
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      font: CardFont;
      colour: string;
      spacing: number;
      align?: CanvasTextAlign;
      outline?: number;
      fit?: number;
    }
  | { kind: 'path'; d: string; x: number; y: number; scale: number; fill?: string; stroke?: string; line?: number };

export interface RoadCardDrawing {
  width: number;
  height: number;
  draws: RoadCardDraw[];
}

const px = (cq: number) => cq * CQ;
const mono = (size: number, weight: CardFont['weight'] = 400): CardFont => ({ family: 'mono', weight, size: px(size) });
const sans = (size: number): CardFont => ({ family: 'sans', weight: 700, size: px(size) });

export const cssFont = ({ family, weight, size }: CardFont): string =>
  `${weight} ${size}px ${family === 'mono' ? MONO : SANS}`;

export const roadCardDrawing = (card: RoadCard, year: string, measure: Measure): RoadCardDrawing => {
  const draws: RoadCardDraw[] = [];
  const left = MARGIN;
  const top = MARGIN;
  const inner = 100 - PAD.left - PAD.right;
  const content = inner - 2 * (PANEL.border + PANEL.pad);
  const x0 = left + px(PAD.left + PANEL.border + PANEL.pad);
  const right = x0 + px(content);
  const text = (value: string, x: number, y: number, font: CardFont, colour: string, spacing = 0, rest = {}) =>
    draws.push({ kind: 'text', text: value, x, y, font, colour, spacing, ...rest });

  let y = top + px(PAD.top);
  text(
    card.edition.toUpperCase(),
    left + px(PAD.left),
    y + px(PRINT.size * LINE) / 2,
    mono(PRINT.size),
    INKS.print,
    px(PRINT.size * PRINT.spacing),
  );
  y += px(PRINT.size * LINE + PRINT.gap);
  const panelTop = y;
  const body: RoadCardDraw[] = [];
  y += px(PANEL.border + PANEL.pad);

  const barWidth = px(BARCODE.width) / BARCODE_WIDTH;
  for (const bar of card.bars) {
    body.push({
      kind: 'rect',
      x: x0 + bar.x * barWidth,
      y,
      width: bar.width * barWidth,
      height: px(BARCODE.height),
      fill: INKS.white,
    });
  }
  const digitsY = y + px(BARCODE.height + BARCODE.gap + (BARCODE.digits * LINE) / 2);
  body.push({
    kind: 'text',
    text: card.digits,
    x: x0,
    y: digitsY,
    font: mono(BARCODE.digits),
    colour: INKS.white,
    spacing: px(BARCODE.digits * 0.1),
  });
  const ledgerX = right - px(LEDGER.width);
  const dash = px(Math.min(LEDGER.width / LEDGER_VIEW.width, LEDGER.height / LEDGER_VIEW.height));
  const ledgerLeft = ledgerX + (px(LEDGER.width) - LEDGER_VIEW.width * dash) / 2;
  const ledgerTop = y + (px(LEDGER.height) - LEDGER_VIEW.height * dash) / 2;
  for (const [dx, dy] of LEDGER_DASHES) {
    body.push({
      kind: 'rect',
      x: ledgerLeft + dx * dash,
      y: ledgerTop + dy * dash,
      width: 7 * dash,
      height: 2.4 * dash,
      fill: INKS.white,
    });
  }
  y += Math.max(px(BARCODE.height + BARCODE.gap + BARCODE.digits * LINE), px(LEDGER.height));

  y += px(NAME.above);
  const handle = handleSize(card.handle);
  const nameHeight = Math.max(px(NAME.tanuki), px(handle * 1.15));
  const nameMiddle = y + nameHeight / 2;
  const sparkleX = right - px(NAME.sparkle);
  const tanukiX = sparkleX - px(NAME.gap + NAME.tanuki);
  const tanukiScale = px(NAME.tanuki) / TANUKI_VIEW.width;
  body.push({
    kind: 'path',
    d: TANUKI_PATH,
    x: tanukiX - TANUKI_VIEW.x * tanukiScale,
    y: nameMiddle - px(NAME.tanuki) / 2 - TANUKI_VIEW.y * tanukiScale,
    scale: tanukiScale,
    fill: INKS.white,
  });
  body.push({
    kind: 'text',
    text: card.handle.toUpperCase(),
    x: x0,
    y: nameMiddle,
    font: sans(handle),
    colour: INKS.outline,
    spacing: -px(handle * 0.01),
    outline: px(NAME.stroke),
    fit: tanukiX - px(NAME.gap) - x0,
  });
  body.push({
    kind: 'path',
    d: SPARKLE_PATH,
    x: sparkleX,
    y: nameMiddle - px(NAME.sparkle) / 2,
    scale: px(NAME.sparkle) / 10,
    fill: INKS.white,
  });
  y += nameHeight + px(NAME.below);

  const sceneWidth = px(content);
  const pixel = (sceneWidth - 2 * px(SCENE.border)) / CARD_SCENE.width;
  const sceneHeight = pixel * CARD_SCENE.height + 2 * px(SCENE.border);
  const sceneTop = y;
  body.push({ kind: 'rect', x: x0, y, width: sceneWidth, height: sceneHeight, fill: INKS.rule });
  for (const path of card.scene) {
    body.push({
      kind: 'path',
      d: path.d,
      x: x0 + px(SCENE.border),
      y: y + px(SCENE.border),
      scale: pixel,
      fill: css(path.ink),
    });
  }
  y += sceneHeight;

  if (card.kpi) {
    const tag = year.slice(-2);
    const tagWidth = Math.max(measure('KPI', mono(KPI.tag), 0), measure(tag, mono(KPI.tag), 0));
    const figureWidth = measure(card.kpi.figure, sans(KPI.figure), 0);
    const label = card.kpi.label.toUpperCase();
    const labelWidth = measure(label, mono(KPI.label, 600), px(KPI.label * 0.1));
    const width = Math.max(tagWidth + px(KPI.gap) + figureWidth, labelWidth) + 2 * px(KPI.padX);
    const height = px(KPI.padTop + KPI.figure + 0.8 + KPI.label * LINE + KPI.padBottom);
    const kx = x0 + px(KPI.inset);
    const ky = sceneTop + px(KPI.inset);
    body.push({ kind: 'rect', x: kx, y: ky, width, height, fill: INKS.orange, radius: px(0.6) });
    const inX = kx + px(KPI.padX);
    const inY = ky + px(KPI.padTop);
    body.push(
      {
        kind: 'text',
        text: 'KPI',
        x: inX,
        y: inY + px(KPI.tag * 0.55),
        font: mono(KPI.tag),
        colour: INKS.rim,
        spacing: 0,
      },
      {
        kind: 'text',
        text: tag,
        x: inX,
        y: inY + px(KPI.tag * 1.65),
        font: mono(KPI.tag),
        colour: INKS.rim,
        spacing: 0,
      },
      {
        kind: 'text',
        text: card.kpi.figure,
        x: inX + tagWidth + px(KPI.gap),
        y: inY + px(KPI.figure / 2),
        font: sans(KPI.figure),
        colour: INKS.rim,
        spacing: 0,
      },
      {
        kind: 'text',
        text: label,
        x: inX,
        y: inY + px(KPI.figure + 0.8 + (KPI.label * LINE) / 2),
        font: mono(KPI.label, 600),
        colour: INKS.rim,
        spacing: px(KPI.label * 0.1),
      },
    );
  }

  if (card.title) {
    y += px(TITLE.above);
    const middle = y + px(TITLE.glyph) / 2;
    body.push({
      kind: 'text',
      text: card.title.toUpperCase(),
      x: x0,
      y: middle,
      font: sans(TITLE.size),
      colour: INKS.white,
      spacing: 0,
    });
    const glyph = card.archetype ? CARD_GLYPHS[card.archetype] : undefined;
    if (glyph) {
      const gx = right - px(TITLE.glyph);
      const unit = px(TITLE.glyph) / 20;
      const line = 1.3 * unit;
      body.push({ kind: 'path', d: circlePath(10, 10, 9.2), x: gx, y, scale: unit, stroke: INKS.white, line });
      const inset = 10 - 10 * 0.62;
      for (const d of glyph.paths) {
        body.push({
          kind: 'path',
          d,
          x: gx + inset * unit,
          y: y + inset * unit,
          scale: unit * 0.62,
          stroke: INKS.white,
          line,
        });
      }
      for (const [cx, cy, r] of glyph.circles ?? []) {
        body.push({
          kind: 'path',
          d: circlePath(cx, cy, r),
          x: gx + inset * unit,
          y: y + inset * unit,
          scale: unit * 0.62,
          stroke: INKS.white,
          line,
        });
      }
    }
    y += px(TITLE.glyph);
  }

  if (card.stats.length) {
    y += px(STATS.above);
    body.push({ kind: 'rect', x: x0, y, width: sceneWidth, height: 1, fill: INKS.rule });
    const column = sceneWidth / card.stats.length;
    const valueY = y + px(STATS.padTop + (STATS.value * 1.1) / 2);
    const labelY = y + px(STATS.padTop + STATS.value * 1.1 + STATS.gap + (STATS.label * LINE) / 2);
    const height = px(STATS.padTop + STATS.value * 1.1 + STATS.gap + STATS.label * LINE + STATS.padBottom);
    card.stats.forEach((stat, index) => {
      const cx = x0 + index * column;
      const inX = cx + (index ? px(STATS.padX) : 0);
      const fit = column - (index ? 2 : 1) * px(STATS.padX);
      if (index) body.push({ kind: 'rect', x: cx, y, width: 1, height, fill: INKS.rule });
      body.push(
        {
          kind: 'text',
          text: stat.value.toUpperCase(),
          x: inX,
          y: valueY,
          font: sans(STATS.value),
          colour: INKS.white,
          spacing: 0,
          fit,
        },
        {
          kind: 'text',
          text: stat.label.toUpperCase(),
          x: inX,
          y: labelY,
          font: mono(STATS.label),
          colour: INKS.white,
          spacing: px(STATS.label * 0.08),
          fit,
        },
      );
    });
    y += height;
  }
  y += px(PANEL.foot + PANEL.border);

  const panelLeft = left + px(PAD.left);
  const panelWidth = px(inner);
  draws.push(
    {
      kind: 'rect',
      x: panelLeft - px(PANEL.ring),
      y: panelTop - px(PANEL.ring),
      width: panelWidth + 2 * px(PANEL.ring),
      height: y - panelTop + 2 * px(PANEL.ring),
      fill: INKS.edge,
      radius: px(PANEL.radius + PANEL.ring),
    },
    {
      kind: 'rect',
      x: panelLeft,
      y: panelTop,
      width: panelWidth,
      height: y - panelTop,
      fill: INKS.rim,
      radius: px(PANEL.radius),
    },
    {
      kind: 'rect',
      x: panelLeft + px(PANEL.border),
      y: panelTop + px(PANEL.border),
      width: panelWidth - 2 * px(PANEL.border),
      height: y - panelTop - 2 * px(PANEL.border),
      fill: INKS.panel,
      radius: px(PANEL.radius - PANEL.border),
    },
    ...body,
  );

  y += px(FOOT.above);
  const footMiddle = y + px(FOOT.slot.height) / 2;
  const serial = mono(PRINT.size);
  const serialSpacing = px(PRINT.size * PRINT.spacing);
  text(card.serial, left + px(PAD.left), footMiddle, serial, INKS.print, serialSpacing);
  const slotX = left + px(PAD.left) + measure(card.serial, serial, serialSpacing) + px(FOOT.slot.gap);
  draws.push({
    kind: 'rect',
    x: slotX,
    y,
    width: px(FOOT.slot.width),
    height: px(FOOT.slot.height),
    stroke: INKS.print,
    line: px(FOOT.slot.border),
    radius: px(FOOT.slot.height) / 2,
  });
  y += px(FOOT.slot.height + FOOT.below);

  const cardHeight = y - top;
  draws.unshift({
    kind: 'card',
    x: left,
    y: top,
    width: WIDTH,
    height: cardHeight,
    corner: { across: WIDTH * CORNER.across, down: px(CORNER.down) },
    radius: px(CORNER.radius),
    fill: INKS.card,
    edge: INKS.edge,
    line: px(0.5),
  });
  draws.push(
    {
      kind: 'rect',
      x: left + WIDTH - px(NOTCH.width),
      y: top + cardHeight * NOTCH.at,
      width: px(NOTCH.width),
      height: px(NOTCH.height),
      fill: INKS.rim,
    },
    {
      kind: 'rect',
      x: left + px(TAB.left),
      y: top + cardHeight * TAB.at,
      width: px(TAB.width),
      height: px(TAB.height),
      fill: INKS.orange,
      stroke: INKS.rim,
      line: px(TAB.border),
      radius: px(TAB.radius),
    },
  );
  return { width: WIDTH + 2 * MARGIN, height: cardHeight + 2 * MARGIN, draws };
};

const circlePath = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const spaced = (context: CanvasRenderingContext2D, spacing: number) => {
  if ('letterSpacing' in context) context.letterSpacing = `${spacing}px`;
};

export const CHECKER = { size: 3, alpha: 0.06 } as const;

const checker = (context: CanvasRenderingContext2D) => {
  const tile = document.createElement('canvas');
  tile.width = tile.height = CHECKER.size * 2;
  const ink = tile.getContext('2d');
  if (!ink) return undefined;
  ink.fillStyle = `rgb(0 0 0 / ${CHECKER.alpha})`;
  ink.fillRect(0, 0, CHECKER.size, CHECKER.size);
  ink.fillRect(CHECKER.size, CHECKER.size, CHECKER.size, CHECKER.size);
  return context.createPattern(tile, 'repeat') ?? undefined;
};

const paintDraw = (context: CanvasRenderingContext2D, draw: RoadCardDraw) => {
  switch (draw.kind) {
    case 'card': {
      const { x, y, width, height, corner, radius, fill, edge, line } = draw;
      context.translate(x, y);
      context.beginPath();
      context.moveTo(radius, 0);
      context.lineTo(corner.across, 0);
      context.lineTo(width, corner.down);
      context.lineTo(width, height - radius);
      context.arcTo(width, height, width - radius, height, radius);
      context.lineTo(radius, height);
      context.arcTo(0, height, 0, height - radius, radius);
      context.lineTo(0, radius);
      context.arcTo(0, 0, radius, 0, radius);
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      const pattern = checker(context);
      if (pattern) {
        context.fillStyle = pattern;
        context.fill();
      }
      context.strokeStyle = edge;
      context.lineWidth = line * 2;
      context.save();
      context.clip();
      context.stroke();
      context.restore();
      context.translate(-x, -y);
      return;
    }
    case 'rect': {
      context.beginPath();
      context.roundRect(draw.x, draw.y, draw.width, draw.height, draw.radius ?? 0);
      if (draw.fill) {
        context.fillStyle = draw.fill;
        context.fill();
      }
      if (draw.stroke) {
        context.strokeStyle = draw.stroke;
        context.lineWidth = draw.line ?? 1;
        context.stroke();
      }
      return;
    }
    case 'text': {
      context.font = cssFont(draw.font);
      spaced(context, draw.spacing);
      context.textAlign = draw.align ?? 'left';
      context.textBaseline = 'middle';
      if (draw.outline) {
        context.strokeStyle = draw.colour;
        context.lineWidth = draw.outline;
        context.strokeText(draw.text, draw.x, draw.y, draw.fit);
      } else {
        context.fillStyle = draw.colour;
        context.fillText(draw.text, draw.x, draw.y, draw.fit);
      }
      spaced(context, 0);
      return;
    }
    case 'path': {
      context.save();
      context.translate(draw.x, draw.y);
      context.scale(draw.scale, draw.scale);
      const path = new Path2D(draw.d);
      if (draw.fill) {
        context.fillStyle = draw.fill;
        context.fill(path);
      }
      if (draw.stroke) {
        context.strokeStyle = draw.stroke;
        context.lineWidth = (draw.line ?? 1) / draw.scale;
        context.lineJoin = 'round';
        context.stroke(path);
      }
      context.restore();
      return;
    }
  }
};

export const roadCardImage = async (card: RoadCard, year: string): Promise<Blob | null> => {
  try {
    await document.fonts?.ready;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return null;
    const measure: Measure = (text, font, spacing) => {
      context.font = cssFont(font);
      spaced(context, spacing);
      const { width } = context.measureText(text);
      spaced(context, 0);
      return width;
    };
    const drawing = roadCardDrawing(card, year, measure);
    canvas.width = drawing.width;
    canvas.height = drawing.height;
    context.fillStyle = INKS.ground;
    context.fillRect(0, 0, drawing.width, drawing.height);
    for (const draw of drawing.draws) paintDraw(context, draw);
    return await new Promise((done) => canvas.toBlob(done, 'image/png'));
  } catch {
    return null;
  }
};
