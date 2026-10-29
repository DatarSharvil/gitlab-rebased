import { BG, css, LAVENDER, MONO, mix, TANUKI_ORANGE } from '../palette';
import { builderScene, SCENE_INKS, type SceneCrop, type ScenePath, scenePaths } from './builderScene';
import {
  BARCODE_WIDTH,
  CARD_GLYPHS,
  CARD_SCENE,
  CARD_SQUARE,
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

interface Piece {
  draws: RoadCardDraw[];
  height: number;
}

const NOTHING: Piece = { draws: [], height: 0 };

const text = (
  value: string,
  x: number,
  y: number,
  font: CardFont,
  colour: string,
  rest: Partial<Extract<RoadCardDraw, { kind: 'text' }>> = {},
): RoadCardDraw => ({ kind: 'text', text: value, x, y, font, colour, spacing: 0, ...rest });

const printed = (value: string, x: number, middle: number) =>
  text(value, x, middle, mono(PRINT.size), INKS.print, { spacing: px(PRINT.size * PRINT.spacing) });

const barcode = (card: RoadCard, x: number, right: number, y: number): Piece => {
  const barWidth = px(BARCODE.width) / BARCODE_WIDTH;
  const draws: RoadCardDraw[] = card.bars.map((bar) => ({
    kind: 'rect',
    x: x + bar.x * barWidth,
    y,
    width: bar.width * barWidth,
    height: px(BARCODE.height),
    fill: INKS.white,
  }));
  draws.push(
    text(
      card.digits,
      x,
      y + px(BARCODE.height + BARCODE.gap + (BARCODE.digits * LINE) / 2),
      mono(BARCODE.digits),
      INKS.white,
      {
        spacing: px(BARCODE.digits * 0.1),
      },
    ),
  );
  const dash = px(Math.min(LEDGER.width / LEDGER_VIEW.width, LEDGER.height / LEDGER_VIEW.height));
  const ledgerLeft = right - px(LEDGER.width) + (px(LEDGER.width) - LEDGER_VIEW.width * dash) / 2;
  const ledgerTop = y + (px(LEDGER.height) - LEDGER_VIEW.height * dash) / 2;
  for (const [dx, dy] of LEDGER_DASHES) {
    draws.push({
      kind: 'rect',
      x: ledgerLeft + dx * dash,
      y: ledgerTop + dy * dash,
      width: 7 * dash,
      height: 2.4 * dash,
      fill: INKS.white,
    });
  }
  return { draws, height: Math.max(px(BARCODE.height + BARCODE.gap + BARCODE.digits * LINE), px(LEDGER.height)) };
};

const name = (card: RoadCard, x: number, right: number, y: number): Piece => {
  const handle = handleSize(card.handle);
  const height = Math.max(px(NAME.tanuki), px(handle * 1.15));
  const middle = y + height / 2;
  const sparkleX = right - px(NAME.sparkle);
  const tanukiX = sparkleX - px(NAME.gap + NAME.tanuki);
  const tanukiScale = px(NAME.tanuki) / TANUKI_VIEW.width;
  return {
    height,
    draws: [
      {
        kind: 'path',
        d: TANUKI_PATH,
        x: tanukiX - TANUKI_VIEW.x * tanukiScale,
        y: middle - px(NAME.tanuki) / 2 - TANUKI_VIEW.y * tanukiScale,
        scale: tanukiScale,
        fill: INKS.white,
      },
      text(card.handle.toUpperCase(), x, middle, sans(handle), INKS.outline, {
        spacing: -px(handle * 0.01),
        outline: px(NAME.stroke),
        fit: tanukiX - px(NAME.gap) - x,
      }),
      {
        kind: 'path',
        d: SPARKLE_PATH,
        x: sparkleX,
        y: middle - px(NAME.sparkle) / 2,
        scale: px(NAME.sparkle) / 10,
        fill: INKS.white,
      },
    ],
  };
};

const scene = (paths: readonly ScenePath[], crop: SceneCrop, x: number, y: number, width: number): Piece => {
  const pixel = (width - 2 * px(SCENE.border)) / crop.width;
  const height = pixel * crop.height + 2 * px(SCENE.border);
  return {
    height,
    draws: [
      { kind: 'rect', x, y, width, height, fill: INKS.rule },
      ...paths.map(
        (path): RoadCardDraw => ({
          kind: 'path',
          d: path.d,
          x: x + px(SCENE.border),
          y: y + px(SCENE.border),
          scale: pixel,
          fill: css(path.ink),
        }),
      ),
    ],
  };
};

const kpi = (card: RoadCard, year: string, measure: Measure, x: number, y: number): RoadCardDraw[] => {
  if (!card.kpi) return [];
  const tag = year.slice(-2);
  const tagWidth = Math.max(measure('KPI', mono(KPI.tag), 0), measure(tag, mono(KPI.tag), 0));
  const figureWidth = measure(card.kpi.figure, sans(KPI.figure), 0);
  const label = card.kpi.label.toUpperCase();
  const labelWidth = measure(label, mono(KPI.label, 600), px(KPI.label * 0.1));
  const width = Math.max(tagWidth + px(KPI.gap) + figureWidth, labelWidth) + 2 * px(KPI.padX);
  const height = px(KPI.padTop + KPI.figure + 0.8 + KPI.label * LINE + KPI.padBottom);
  const kx = x + px(KPI.inset);
  const ky = y + px(KPI.inset);
  const inX = kx + px(KPI.padX);
  const inY = ky + px(KPI.padTop);
  return [
    { kind: 'rect', x: kx, y: ky, width, height, fill: INKS.orange, radius: px(0.6) },
    text('KPI', inX, inY + px(KPI.tag * 0.55), mono(KPI.tag), INKS.rim),
    text(tag, inX, inY + px(KPI.tag * 1.65), mono(KPI.tag), INKS.rim),
    text(card.kpi.figure, inX + tagWidth + px(KPI.gap), inY + px(KPI.figure / 2), sans(KPI.figure), INKS.rim),
    text(label, inX, inY + px(KPI.figure + 0.8 + (KPI.label * LINE) / 2), mono(KPI.label, 600), INKS.rim, {
      spacing: px(KPI.label * 0.1),
    }),
  ];
};

const title = (card: RoadCard, x: number, right: number, y: number): Piece => {
  if (!card.title) return NOTHING;
  const draws = [text(card.title.toUpperCase(), x, y + px(TITLE.glyph) / 2, sans(TITLE.size), INKS.white)];
  const glyph = card.archetype ? CARD_GLYPHS[card.archetype] : undefined;
  if (glyph) {
    const gx = right - px(TITLE.glyph);
    const unit = px(TITLE.glyph) / 20;
    const line = 1.3 * unit;
    const inset = 10 - 10 * 0.62;
    const inner = (d: string): RoadCardDraw => ({
      kind: 'path',
      d,
      x: gx + inset * unit,
      y: y + inset * unit,
      scale: unit * 0.62,
      stroke: INKS.white,
      line,
    });
    draws.push(
      { kind: 'path', d: circlePath(10, 10, 9.2), x: gx, y, scale: unit, stroke: INKS.white, line },
      ...glyph.paths.map(inner),
      ...(glyph.circles ?? []).map(([cx, cy, r]) => inner(circlePath(cx, cy, r))),
    );
  }
  return { draws, height: px(TITLE.glyph) };
};

const STATS_HEIGHT = px(STATS.padTop + STATS.value * 1.1 + STATS.gap + STATS.label * LINE + STATS.padBottom);

const stats = (card: RoadCard, x: number, width: number, y: number): Piece => {
  if (!card.stats.length) return NOTHING;
  const draws: RoadCardDraw[] = [{ kind: 'rect', x, y, width, height: 1, fill: INKS.rule }];
  const column = width / card.stats.length;
  const valueY = y + px(STATS.padTop + (STATS.value * 1.1) / 2);
  const labelY = y + px(STATS.padTop + STATS.value * 1.1 + STATS.gap + (STATS.label * LINE) / 2);
  card.stats.forEach((stat, index) => {
    const cx = x + index * column;
    const inX = cx + (index ? px(STATS.padX) : 0);
    const fit = column - (index ? 2 : 1) * px(STATS.padX);
    if (index) draws.push({ kind: 'rect', x: cx, y, width: 1, height: STATS_HEIGHT, fill: INKS.rule });
    draws.push(
      text(stat.value.toUpperCase(), inX, valueY, sans(STATS.value), INKS.white, { fit }),
      text(stat.label.toUpperCase(), inX, labelY, mono(STATS.label), INKS.white, {
        spacing: px(STATS.label * 0.08),
        fit,
      }),
    );
  });
  return { draws, height: STATS_HEIGHT };
};

const panel = (x: number, y: number, width: number, height: number): RoadCardDraw[] => [
  {
    kind: 'rect',
    x: x - px(PANEL.ring),
    y: y - px(PANEL.ring),
    width: width + 2 * px(PANEL.ring),
    height: height + 2 * px(PANEL.ring),
    fill: INKS.edge,
    radius: px(PANEL.radius + PANEL.ring),
  },
  { kind: 'rect', x, y, width, height, fill: INKS.rim, radius: px(PANEL.radius) },
  {
    kind: 'rect',
    x: x + px(PANEL.border),
    y: y + px(PANEL.border),
    width: width - 2 * px(PANEL.border),
    height: height - 2 * px(PANEL.border),
    fill: INKS.panel,
    radius: px(PANEL.radius - PANEL.border),
  },
];

const foot = (card: RoadCard, measure: Measure, x: number, y: number): Piece => {
  const serial = printed(card.serial, x, y + px(FOOT.slot.height) / 2);
  const serialWidth = measure(card.serial, mono(PRINT.size), px(PRINT.size * PRINT.spacing));
  return {
    height: px(FOOT.slot.height),
    draws: [
      serial,
      {
        kind: 'rect',
        x: x + serialWidth + px(FOOT.slot.gap),
        y,
        width: px(FOOT.slot.width),
        height: px(FOOT.slot.height),
        stroke: INKS.print,
        line: px(FOOT.slot.border),
        radius: px(FOOT.slot.height) / 2,
      },
    ],
  };
};

const body = (x: number, y: number, width: number, height: number): RoadCardDraw => ({
  kind: 'card',
  x,
  y,
  width,
  height,
  corner: { across: width - WIDTH * (1 - CORNER.across), down: px(CORNER.down) },
  radius: px(CORNER.radius),
  fill: INKS.card,
  edge: INKS.edge,
  line: px(0.5),
});

const edges = (x: number, y: number, width: number, height: number): RoadCardDraw[] => [
  {
    kind: 'rect',
    x: x + width - px(NOTCH.width),
    y: y + height * NOTCH.at,
    width: px(NOTCH.width),
    height: px(NOTCH.height),
    fill: INKS.rim,
  },
  {
    kind: 'rect',
    x: x + px(TAB.left),
    y: y + height * TAB.at,
    width: px(TAB.width),
    height: px(TAB.height),
    fill: INKS.orange,
    stroke: INKS.rim,
    line: px(TAB.border),
    radius: px(TAB.radius),
  },
];

export const roadCardDrawing = (card: RoadCard, year: string, measure: Measure): RoadCardDrawing => {
  const left = MARGIN;
  const top = MARGIN;
  const panelLeft = left + px(PAD.left);
  const panelWidth = px(100 - PAD.left - PAD.right);
  const x0 = panelLeft + px(PANEL.border + PANEL.pad);
  const content = panelWidth - 2 * px(PANEL.border + PANEL.pad);
  const right = x0 + content;
  const inside: RoadCardDraw[] = [];
  let y = top + px(PAD.top);
  const edition = printed(card.edition.toUpperCase(), panelLeft, y + px(PRINT.size * LINE) / 2);
  y += px(PRINT.size * LINE + PRINT.gap);
  const panelTop = y;
  const add = (piece: Piece, after = 0) => {
    inside.push(...piece.draws);
    y += piece.height + after;
  };

  y += px(PANEL.border + PANEL.pad);
  add(barcode(card, x0, right, y), px(NAME.above));
  add(name(card, x0, right, y), px(NAME.below));
  const sceneTop = y;
  add(scene(card.scene, CARD_SCENE, x0, y, content));
  inside.push(...kpi(card, year, measure, x0, sceneTop));
  if (card.title) {
    y += px(TITLE.above);
    add(title(card, x0, right, y));
  }
  if (card.stats.length) {
    y += px(STATS.above);
    add(stats(card, x0, content, y));
  }
  y += px(PANEL.foot + PANEL.border);
  const panelHeight = y - panelTop;

  y += px(FOOT.above);
  const footer = foot(card, measure, panelLeft, y);
  y += footer.height + px(FOOT.below);
  const height = y - top;
  return {
    width: WIDTH + 2 * MARGIN,
    height: height + 2 * MARGIN,
    draws: [
      body(left, top, WIDTH, height),
      edition,
      ...panel(panelLeft, panelTop, panelWidth, panelHeight),
      ...inside,
      ...footer.draws,
      ...edges(left, top, WIDTH, height),
    ],
  };
};

const LANDSCAPE = { margin: 28, top: 3.2, gap: 1.8, pad: 3.2, side: 5.5, column: 4, foot: 2.2 } as const;

/** The same card turned on its side: the archetype's scene square on the left, the rest in a column beside it. */
export const roadCardLandscape = (
  card: RoadCard,
  year: string,
  measure: Measure,
  width: number,
  height: number,
): RoadCardDrawing => {
  const { margin } = LANDSCAPE;
  const cardWidth = width - 2 * margin;
  const cardHeight = height - 2 * margin;
  const panelLeft = margin + px(LANDSCAPE.side);
  const panelWidth = cardWidth - 2 * px(LANDSCAPE.side);
  const inset = px(PANEL.border + LANDSCAPE.pad);
  const editionMiddle = margin + px(LANDSCAPE.top + (PRINT.size * LINE) / 2);
  const panelTop = margin + px(LANDSCAPE.top + PRINT.size * LINE + LANDSCAPE.gap);
  const footTop = margin + cardHeight - px(LANDSCAPE.foot + FOOT.slot.height);
  const panelHeight = footTop - px(LANDSCAPE.gap) - panelTop;
  const x0 = panelLeft + inset;
  const y0 = panelTop + inset;
  const square = panelHeight - 2 * inset;
  const columnLeft = x0 + square + px(LANDSCAPE.column);
  const right = panelLeft + panelWidth - inset;
  const columnWidth = right - columnLeft;

  const top = barcode(card, columnLeft, right, y0);
  const handle = name(card, columnLeft, right, y0 + top.height + px(NAME.above + NAME.below));
  const titled = title(
    card,
    columnLeft,
    right,
    y0 + top.height + px(NAME.above + NAME.below) + handle.height + px(TITLE.above),
  );
  const counted = stats(card, columnLeft, columnWidth, y0 + square - STATS_HEIGHT);
  const art = scenePaths(builderScene(card.archetype), CARD_SQUARE);
  return {
    width,
    height,
    draws: [
      body(margin, margin, cardWidth, cardHeight),
      printed(card.edition.toUpperCase(), panelLeft, editionMiddle),
      ...panel(panelLeft, panelTop, panelWidth, panelHeight),
      ...scene(art, CARD_SQUARE, x0, y0, square).draws,
      ...kpi(card, year, measure, x0, y0),
      ...top.draws,
      ...handle.draws,
      ...titled.draws,
      ...counted.draws,
      ...foot(card, measure, panelLeft, footTop).draws,
      ...edges(margin, margin, cardWidth, cardHeight),
    ],
  };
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
