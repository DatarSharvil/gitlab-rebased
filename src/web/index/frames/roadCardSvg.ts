import opentype, { type Font, type Glyph } from 'opentype.js';
import { BG, css } from '../palette';
import type { CardFont, Paint, RoadCardDraw, RoadCardDrawing } from './roadCardDrawing';
import { CARD, CARD_INKS, ringPlaces, STAMP, STAMP_WEAR, stampWords } from './yourCardFrame';

export type Measure = (text: string, font: CardFont, spacing: number) => number;

export interface CardFontFiles {
  sansRegular: ArrayBuffer;
  monoRegular: ArrayBuffer;
}

export interface CardFaces {
  sans: Font;
  mono: Font;
}

export const cardFaces = ({ sansRegular, monoRegular }: CardFontFiles): CardFaces => ({
  sans: opentype.parse(sansRegular),
  mono: opentype.parse(monoRegular),
});

const glyphRun = (face: Font, text: string, size: number, spacing: number) => {
  const scale = size / face.unitsPerEm;
  const glyphs = face.stringToGlyphs(text);
  const placed: { glyph: Glyph; x: number; advance: number }[] = [];
  let x = 0;
  glyphs.forEach((glyph, index) => {
    const advance = (glyph.advanceWidth ?? 0) * scale;
    placed.push({ glyph, x, advance });
    const next = glyphs[index + 1];
    x += advance + spacing + (next ? face.getKerningValue(glyph, next) * scale : 0);
  });
  return { placed, width: x };
};

export const facesMeasure =
  (faces: CardFaces): Measure =>
  (text, font, spacing) =>
    glyphRun(faces[font.family], text, font.size, spacing).width;

const n = (value: number) => Number(value.toFixed(2));

const element = (name: string, attributes: Record<string, string | number | undefined>, inside = '') => {
  const written = Object.entries(attributes)
    .flatMap(([key, value]) =>
      value === undefined ? [] : [`${key}="${typeof value === 'number' ? n(value) : value}"`],
    )
    .join(' ');
  return inside ? `<${name} ${written}>${inside}</${name}>` : `<${name} ${written}/>`;
};

const textOutline = (faces: CardFaces, text: string, font: CardFont, spacing: number, middle: number) => {
  const face = faces[font.family];
  const baseline = middle + (((face.ascender + face.descender) / 2) * font.size) / face.unitsPerEm;
  const { placed, width } = glyphRun(face, text, font.size, spacing);
  return {
    d: placed.map(({ glyph, x }) => glyph.getPath(x, baseline, font.size).toPathData(2)).join(''),
    width,
  };
};

const ringOutline = (face: Font, text: string) => {
  const { placed } = glyphRun(face, text, STAMP.ring.size, 0);
  const places = ringPlaces(placed.map(({ advance }) => advance));
  return placed
    .map(({ glyph, advance }, index) => {
      const { x, y, turn } = places[index] ?? { x: 0, y: 0, turn: 0 };
      return element('path', {
        d: glyph.getPath(-advance / 2, 0, STAMP.ring.size).toPathData(2),
        transform: `translate(${n(x)} ${n(y)}) rotate(${n(turn)})`,
      });
    })
    .join('');
};

class Defs {
  private written: string[] = [];

  paint(paint: Paint): string {
    if (typeof paint === 'string') return paint;
    const id = `gradient${this.written.length}`;
    const { from, to } = paint;
    const stops = paint.stops.map(([offset, colour]) => element('stop', { offset, 'stop-color': colour })).join('');
    this.written.push(
      element(
        'linearGradient',
        { id, gradientUnits: 'userSpaceOnUse', x1: from.x, y1: from.y, x2: to.x, y2: to.y },
        stops,
      ),
    );
    return `url(#${id})`;
  }

  get markup(): string {
    return this.written.length ? `<defs>${this.written.join('')}</defs>` : '';
  }
}

const stampSvg = (faces: CardFaces, { x, y, size, year }: Extract<RoadCardDraw, { kind: 'stamp' }>) => {
  const centre = STAMP.view / 2;
  const words = stampWords(year);
  const middle = glyphRun(faces.mono, words.middle, STAMP.middle.size, 0);
  const rings = STAMP.rings
    .map(([radius, line]) => element('circle', { cx: centre, cy: centre, r: radius, 'stroke-width': line }))
    .join('');
  const lettering = element(
    'g',
    { fill: CARD_INKS.stamp, stroke: 'none' },
    ringOutline(faces.mono, words.ring) +
      element('path', {
        d: middle.placed
          .map(({ glyph, x: at }) =>
            glyph.getPath(centre - middle.width / 2 + at, STAMP.middle.baseline, STAMP.middle.size).toPathData(2),
          )
          .join(''),
      }),
  );
  return element(
    'g',
    {
      transform: `translate(${n(x)} ${n(y)}) rotate(${CARD.stamp.turn}) scale(${n(size / STAMP.view)}) translate(-${centre} -${centre})`,
      opacity: CARD.stamp.opacity,
    },
    element('circle', {
      cx: centre,
      cy: centre,
      r: STAMP.backing,
      fill: CARD_INKS.backing,
    }) +
      element('g', { fill: 'none', stroke: CARD_INKS.stamp }, rings + lettering) +
      element('path', { d: STAMP_WEAR, fill: CARD_INKS.backing }),
  );
};

const drawSvg = (faces: CardFaces, defs: Defs, draw: RoadCardDraw): string => {
  switch (draw.kind) {
    case 'rect':
      return element('rect', {
        x: draw.x,
        y: draw.y,
        width: draw.width,
        height: draw.height,
        rx: draw.radius,
        fill: defs.paint(draw.fill),
        stroke: draw.stroke,
      });
    case 'text': {
      const { d, width } = textOutline(faces, draw.text, draw.font, draw.spacing, draw.y);
      const squeeze = draw.fit !== undefined && width > draw.fit ? draw.fit / width : 1;
      return element('path', { d, transform: `matrix(${n(squeeze)} 0 0 1 ${n(draw.x)} 0)`, fill: draw.colour });
    }
    case 'path':
      return element('path', {
        d: draw.d,
        transform: `translate(${n(draw.x)} ${n(draw.y)}) scale(${n(draw.scale)})`,
        fill: defs.paint(draw.fill),
        'fill-opacity': draw.alpha,
      });
    case 'stamp':
      return stampSvg(faces, draw);
  }
};

export const roadCardSvg = ({ width, height, draws }: RoadCardDrawing, faces: CardFaces): string => {
  const defs = new Defs();
  const drawn = draws.map((draw) => drawSvg(faces, defs, draw)).join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    defs.markup,
    element('rect', { width, height, fill: css(BG) }),
    drawn,
    '</svg>',
  ].join('');
};
