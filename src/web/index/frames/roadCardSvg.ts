import opentype, { type Font, type Glyph } from 'opentype.js';
import { type CardFont, CHECKER, type Measure, type RoadCardDraw, type RoadCardDrawing } from './roadCardCanvas';

/** The fonts the card is set in, read by whichever runtime renders it. */
export interface CardFontFiles {
  sansRegular: ArrayBuffer;
  sansSemiBold: ArrayBuffer;
  monoRegular: ArrayBuffer;
}

export interface CardFaces {
  sans: Font;
  sansBold: Font;
  mono: Font;
}

export const cardFaces = ({ sansRegular, sansSemiBold, monoRegular }: CardFontFiles): CardFaces => ({
  sans: opentype.parse(sansRegular),
  sansBold: opentype.parse(sansSemiBold),
  mono: opentype.parse(monoRegular),
});

// The subset fonts stop at sans semibold and mono regular, so the card's heavier weights are set in those.
const faceOf = (faces: CardFaces, { family, weight }: CardFont): Font =>
  family === 'mono' ? faces.mono : weight >= 600 ? faces.sansBold : faces.sans;

const glyphRun = (face: Font, text: string, size: number, spacing: number) => {
  const scale = size / face.unitsPerEm;
  const glyphs = face.stringToGlyphs(text);
  const placed: { glyph: Glyph; x: number }[] = [];
  let x = 0;
  glyphs.forEach((glyph, index) => {
    placed.push({ glyph, x });
    const next = glyphs[index + 1];
    x += (glyph.advanceWidth ?? 0) * scale + spacing + (next ? face.getKerningValue(glyph, next) * scale : 0);
  });
  return { placed, width: x };
};

export const facesMeasure =
  (faces: CardFaces): Measure =>
  (text, font, spacing) =>
    glyphRun(faceOf(faces, font), text, font.size, spacing).width;

/** Text as outlines, its middle at `middle` as a canvas's middle baseline sets it. */
export const textOutline = (
  faces: CardFaces,
  text: string,
  font: CardFont,
  spacing: number,
  x: number,
  middle: number,
): { d: string; width: number } => {
  const face = faceOf(faces, font);
  const baseline = middle + (((face.ascender + face.descender) / 2) * font.size) / face.unitsPerEm;
  const { placed, width } = glyphRun(face, text, font.size, spacing);
  return {
    d: placed.map(({ glyph, x: along }) => glyph.getPath(x + along, baseline, font.size).toPathData(2)).join(''),
    width,
  };
};

const n = (value: number) => Number(value.toFixed(2));

const element = (name: string, attributes: Record<string, string | number | undefined>, inside = '') => {
  const written = Object.entries(attributes)
    .flatMap(([key, value]) =>
      value === undefined ? [] : [`${key}="${typeof value === 'number' ? n(value) : value}"`],
    )
    .join(' ');
  return inside ? `<${name} ${written}>${inside}</${name}>` : `<${name} ${written}/>`;
};

const cardOutline = ({ x, y, width, height, corner, radius: r }: Extract<RoadCardDraw, { kind: 'card' }>) => {
  const right = x + width;
  const bottom = y + height;
  return [
    `M${n(x + r)} ${n(y)}H${n(x + corner.across)}L${n(right)} ${n(y + corner.down)}V${n(bottom - r)}`,
    `A${n(r)} ${n(r)} 0 0 1 ${n(right - r)} ${n(bottom)}H${n(x + r)}`,
    `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(bottom - r)}V${n(y + r)}`,
    `A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`,
  ].join('');
};

const drawSvg = (faces: CardFaces, draw: RoadCardDraw): string => {
  switch (draw.kind) {
    case 'card': {
      const d = cardOutline(draw);
      const tile = CHECKER.size;
      const square = (at: number) =>
        element('rect', { x: at, y: at, width: tile, height: tile, fill: '#000', 'fill-opacity': CHECKER.alpha });
      return [
        element(
          'defs',
          {},
          element(
            'pattern',
            {
              id: 'card-checker',
              x: draw.x,
              y: draw.y,
              width: tile * 2,
              height: tile * 2,
              patternUnits: 'userSpaceOnUse',
            },
            square(0) + square(tile),
          ) + element('clipPath', { id: 'card-body' }, element('path', { d })),
        ),
        element('path', { d, fill: draw.fill }),
        element('path', { d, fill: 'url(#card-checker)' }),
        element('path', {
          d,
          fill: 'none',
          stroke: draw.edge,
          'stroke-width': draw.line * 2,
          'clip-path': 'url(#card-body)',
        }),
      ].join('');
    }
    case 'rect':
      return element('rect', {
        x: draw.x,
        y: draw.y,
        width: draw.width,
        height: draw.height,
        rx: draw.radius,
        fill: draw.fill ?? 'none',
        stroke: draw.stroke,
        'stroke-width': draw.stroke ? (draw.line ?? 1) : undefined,
      });
    case 'text': {
      const { d, width } = textOutline(faces, draw.text, draw.font, draw.spacing, 0, draw.y);
      const squeeze = draw.fit !== undefined && width > draw.fit ? draw.fit / width : 1;
      const shown = width * squeeze;
      const shift = draw.align === 'center' ? shown / 2 : draw.align === 'right' || draw.align === 'end' ? shown : 0;
      const left = draw.x - shift;
      const paint = draw.outline
        ? { fill: 'none', stroke: draw.colour, 'stroke-width': draw.outline }
        : { fill: draw.colour };
      return element('path', { d, transform: `matrix(${n(squeeze)} 0 0 1 ${n(left)} 0)`, ...paint });
    }
    case 'path':
      return element('path', {
        d: draw.d,
        transform: `translate(${n(draw.x)} ${n(draw.y)}) scale(${draw.scale})`,
        fill: draw.fill ?? 'none',
        stroke: draw.stroke,
        'stroke-width': draw.stroke ? (draw.line ?? 1) / draw.scale : undefined,
        'stroke-linejoin': draw.stroke ? 'round' : undefined,
      });
  }
};

export const roadCardMarkup = (drawing: RoadCardDrawing, faces: CardFaces): string =>
  drawing.draws.map((draw) => drawSvg(faces, draw)).join('');
