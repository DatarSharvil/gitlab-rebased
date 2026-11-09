import opentype, { type Font } from 'opentype.js';
import type { CardFont, Drawing, Measure, Op, Raster, Stops } from '../../index/game/end/drawList';
import { base64Of, pngOf } from './pngOf';

export interface CardFontFiles {
  sansRegular: ArrayBuffer;
  sansMedium: ArrayBuffer;
  sansSemiBold: ArrayBuffer;
  monoRegular: ArrayBuffer;
  monoMedium: ArrayBuffer;
}

export type CardFaces = Record<`${CardFont['family']}${CardFont['weight']}`, Font>;

export const cardFaces = (files: CardFontFiles): CardFaces => {
  const sans400 = opentype.parse(files.sansRegular);
  const mono400 = opentype.parse(files.monoRegular);
  const mono500 = opentype.parse(files.monoMedium);
  return {
    sans400,
    sans500: opentype.parse(files.sansMedium),
    sans600: opentype.parse(files.sansSemiBold),
    mono400,
    mono500,
    mono600: mono500,
  };
};

const faceOf = (faces: CardFaces, { family, weight }: CardFont) => faces[`${family}${weight}`];

const glyphRun = (face: Font, text: string, size: number, spacing: number) => {
  const scale = size / face.unitsPerEm;
  const glyphs = face.stringToGlyphs(text);
  const placed: { glyph: (typeof glyphs)[number]; x: number }[] = [];
  let x = 0;
  glyphs.forEach((glyph, index) => {
    placed.push({ glyph, x });
    const next = glyphs[index + 1];
    x += (glyph.advanceWidth ?? 0) * scale + (next ? spacing + face.getKerningValue(glyph, next) * scale : 0);
  });
  return { placed, width: x };
};

export const facesMeasure =
  (faces: CardFaces): Measure =>
  (text, font) =>
    glyphRun(faceOf(faces, font), text, font.size, 0).width;

const n = (value: number) => Number(value.toFixed(3));

const element = (name: string, attributes: Record<string, string | number | undefined>, inside = '') => {
  const written = Object.entries(attributes)
    .flatMap(([key, value]) =>
      value === undefined ? [] : [`${key}="${typeof value === 'number' ? n(value) : value}"`],
    )
    .join(' ');
  return inside ? `<${name} ${written}>${inside}</${name}>` : `<${name} ${written}/>`;
};

const RGBA = /^rgba?\(([^)]+)\)$/;

const colourOf = (css: string): { colour: string; opacity?: number } => {
  const found = RGBA.exec(css.replace(/\s/g, ''));
  if (!found?.[1]) return { colour: css };
  const [r, g, b, a] = found[1].split(',').map(Number);
  return { colour: `rgb(${r},${g},${b})`, ...(a === undefined || a === 1 ? {} : { opacity: a }) };
};

const fillOf = (css: string, alpha = 1) => {
  const { colour, opacity } = colourOf(css);
  const together = (opacity ?? 1) * alpha;
  return { fill: colour, 'fill-opacity': together === 1 ? undefined : together };
};

const stopsOf = (stops: Stops) =>
  stops
    .map(([offset, css]) => {
      const { colour, opacity } = colourOf(css);
      return element('stop', { offset, 'stop-color': colour, 'stop-opacity': opacity });
    })
    .join('');

class Defs {
  private written: string[] = [];
  private images = new WeakMap<Raster, string>();

  private next(): string {
    return `d${this.written.length}`;
  }

  add(markup: (id: string) => string): string {
    const id = this.next();
    this.written.push(markup(id));
    return `url(#${id})`;
  }

  image(raster: Raster): string {
    const known = this.images.get(raster);
    if (known) return known;
    const href = `data:image/png;base64,${base64Of(pngOf(raster))}`;
    this.images.set(raster, href);
    return href;
  }

  get markup(): string {
    return this.written.length ? `<defs>${this.written.join('')}</defs>` : '';
  }
}

const box = (op: { x: number; y: number; w: number; h: number }) => ({
  x: op.x,
  y: op.y,
  width: op.w,
  height: op.h,
});

const drawSvg = (faces: CardFaces, defs: Defs, op: Op): string => {
  switch (op.kind) {
    case 'fill':
      return element('rect', { ...box(op), ...fillOf(op.colour) });
    case 'linear': {
      const fill = defs.add((id) =>
        element(
          'linearGradient',
          { id, gradientUnits: 'userSpaceOnUse', x1: op.from[0], y1: op.from[1], x2: op.to[0], y2: op.to[1] },
          stopsOf(op.stops),
        ),
      );
      return element('rect', { ...box(op), fill });
    }
    case 'radial': {
      const fill = defs.add((id) =>
        element(
          'radialGradient',
          { id, gradientUnits: 'userSpaceOnUse', cx: op.cx, cy: op.cy, r: op.r, fx: op.cx, fy: op.cy },
          stopsOf(op.stops),
        ),
      );
      return element('rect', { ...box(op), fill });
    }
    case 'disc':
      return element('circle', { cx: op.cx, cy: op.cy, r: op.r, ...fillOf(op.colour) });
    case 'raster':
      return element('image', {
        ...box(op),
        href: defs.image(op.raster),
        preserveAspectRatio: 'none',
        'image-rendering': 'optimizeSpeed',
      });
    case 'grain': {
      const href = defs.image(op.raster);
      const { width, height } = op.raster;
      const fill = defs.add((id) =>
        element(
          'pattern',
          { id, patternUnits: 'userSpaceOnUse', x: 0, y: 0, width, height },
          element('image', { width, height, href, 'image-rendering': 'optimizeSpeed' }),
        ),
      );
      return element('rect', { ...box(op), fill, opacity: op.alpha, style: `mix-blend-mode:${op.blend}` });
    }
    case 'text': {
      const face = faceOf(faces, op.font);
      const { placed } = glyphRun(face, op.text, op.font.size, op.spacing);
      const d = placed.map(({ glyph, x }) => glyph.getPath(op.x + x, op.y, op.font.size).toPathData(2)).join('');
      return d ? element('path', { d, ...fillOf(op.colour, op.alpha) }) : '';
    }
    case 'path':
      return element('path', {
        d: op.d,
        transform: `translate(${n(op.x)} ${n(op.y)}) scale(${n(op.scale)})`,
        ...fillOf(op.colour),
      });
    case 'group':
      return element(
        'g',
        { transform: `translate(${n(op.x)} ${n(op.y)}) scale(${n(op.scale)})` },
        op.ops.map((inner) => drawSvg(faces, defs, inner)).join(''),
      );
  }
};

export const drawingSvg = ({ width, height, ops }: Drawing, faces: CardFaces): string => {
  const defs = new Defs();
  const drawn = ops.map((op) => drawSvg(faces, defs, op)).join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    defs.markup,
    drawn,
    '</svg>',
  ].join('');
};
