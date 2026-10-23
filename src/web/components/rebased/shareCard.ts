import satori from 'satori';
import type { ShareCardFigures } from '../../figures/shareCard';
import { COMPOSED_GROUND, TANUKI_PATH, TANUKI_VIEW } from '../../index/frames/cardComposition';
import { MATERIAL_SIZE, type MaterialLayer, material } from '../../index/frames/cardMaterial';
import type { CardStat } from '../../index/frames/yourCardFrame';
import { CARD_SIZE, type CardArt } from '../../index/frames/yourCardStage';
import { css, INK as INK_RGB, MUTED_INK } from '../../index/palette';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

type Style = Record<string, string | number>;

type Children = string | CardNode | (string | CardNode)[];

/** The element tree satori lays out, which is the shape of a React element without React. */
export type CardNode =
  | { type: 'div'; props: { style: Style; children?: Children } }
  | { type: 'img'; props: { src: string; width: number; height: number; style: Style } };

/** The fonts the card is set in, read by whichever runtime renders it. */
export interface ShareCardAssets {
  sansRegular: ArrayBuffer;
  sansSemiBold: ArrayBuffer;
  monoRegular: ArrayBuffer;
}

const div = (style: Style, children?: Children): CardNode => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});

const PAD = 48;
const ART = SHARE_CARD_HEIGHT - PAD * 2;
const SCALE = ART / CARD_SIZE;
const GAP = 56;
const COLUMN = SHARE_CARD_WIDTH - PAD - (PAD + ART + GAP);
const STAT_GAP = 24;
const STAT_ROOM = (COLUMN - STAT_GAP * 2) / 3;
const INK = css(INK_RGB);
const MUTE = css(MUTED_INK);

const sans = (fontSize: number, fontWeight: 400 | 600 = 400): Style => ({
  fontFamily: 'GitLab Sans',
  fontWeight,
  fontSize,
  lineHeight: 1.2,
  color: INK,
});

const mono = (fontSize: number, color: string): Style => ({
  fontFamily: 'GitLab Mono',
  fontWeight: 400,
  fontSize,
  lineHeight: 1.4,
  letterSpacing: fontSize * 0.09,
  color,
});

/** satori lays text out but cannot be asked how wide it is, so sizes step down from a fair guess at an em's width. */
const fitted = (size: number, room: number, characters: number, em: number): number =>
  Math.max(Math.round(size * 0.4), Math.min(size, Math.floor(room / Math.max(1, characters * em))));

const oneLine: Style = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

const svgUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const image = (svg: string, style: Style): CardNode => ({
  type: 'img',
  props: { src: svgUri(svg), width: ART, height: ART, style: { position: 'absolute', left: 0, top: 0, ...style } },
});

const WHOLE = `width="${MATERIAL_SIZE}" height="${MATERIAL_SIZE}"`;

// The material as SVG resvg can draw: canvas grain becomes a turbulence filter, blended the same way.
const layerSvg = (layer: MaterialLayer, id: string): string => {
  switch (layer.kind) {
    case 'fill':
      return `<rect ${WHOLE} fill="${layer.colour}"/>`;
    case 'linear': {
      const [x1, y1] = layer.from;
      const [x2, y2] = layer.to;
      const stops = layer.stops.map(([offset, colour]) => `<stop offset="${offset}" stop-color="${colour}"/>`).join('');
      return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops}</linearGradient><rect ${WHOLE} fill="url(#${id})"/>`;
    }
    case 'radial':
      return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${layer.x}" cy="${layer.y}" r="${layer.radius}"><stop offset="0" stop-color="${layer.inner}"/><stop offset="1" stop-color="${layer.outer}"/></radialGradient><rect ${WHOLE} fill="url(#${id})"/>`;
    case 'rects':
      return layer.rects
        .map(
          ([x, y, width, height]) =>
            `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${layer.colour}"/>`,
        )
        .join('');
    case 'circle':
      return `<circle cx="${layer.x}" cy="${layer.y}" r="${layer.radius}" fill="${layer.colour}"/>`;
    case 'dither': {
      const runs: string[] = [];
      const rows = Math.ceil(layer.lit.length / layer.columns);
      for (let y = 0; y < rows; y++) {
        let x = 0;
        while (x < layer.columns) {
          if (!layer.lit[y * layer.columns + x]) {
            x++;
            continue;
          }
          const from = x;
          while (x < layer.columns && layer.lit[y * layer.columns + x]) x++;
          runs.push(
            `M${from * layer.cell} ${y * layer.cell}h${(x - from) * layer.cell}v${layer.cell}h${(from - x) * layer.cell}z`,
          );
        }
      }
      return `<rect ${WHOLE} fill="${layer.dark}"/><path d="${runs.join('')}" fill="${layer.light}"/>`;
    }
    case 'specks':
      return layer.specks
        .map(
          ({ x, y, size, alpha }) =>
            `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" fill="${layer.colour}" fill-opacity="${alpha.toFixed(2)}"/>`,
        )
        .join('');
    case 'grain':
      return `<filter id="${id}" x="0" y="0" width="1" height="1" filterUnits="objectBoundingBox"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="99"/><feColorMatrix type="matrix" values="0.33 0.33 0.33 0 0 0.33 0.33 0.33 0 0 0.33 0.33 0.33 0 0 0 0 0 0 1"/></filter><rect ${WHOLE} filter="url(#${id})" opacity="${layer.alpha}" style="mix-blend-mode:${layer.blend}"/>`;
    case 'glyphs':
      return '';
  }
};

const svgOf = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MATERIAL_SIZE}" height="${MATERIAL_SIZE}" viewBox="0 0 ${CARD_SIZE} ${CARD_SIZE}">${body}</svg>`;

const layersSvg = (layers: readonly MaterialLayer[], from: number) =>
  layers.map((layer, index) => layerSvg(layer, `m${from + index}`)).join('');

const splitAtGlyphs = (art: CardArt) => {
  const layers = material(art.look.material);
  const at = layers.findIndex(({ kind }) => kind === 'glyphs');
  return at < 0
    ? { under: layers, glyphs: undefined, over: [], overFrom: layers.length }
    : { under: layers.slice(0, at), glyphs: layers[at], over: layers.slice(at + 1), overFrom: at + 1 };
};

const TANUKI_WIDTH = Math.round(CARD_SIZE * 0.05);
const TANUKI_INSET = Math.round(CARD_SIZE * 0.04);

const tanukiSvg = () => {
  const scale = TANUKI_WIDTH / TANUKI_VIEW.width;
  const x = CARD_SIZE - TANUKI_INSET - TANUKI_WIDTH;
  return `<g transform="translate(${x} ${TANUKI_INSET}) scale(${scale}) translate(${-TANUKI_VIEW.x} ${-TANUKI_VIEW.y})"><path d="${TANUKI_PATH}" fill="#fff"/></g>`;
};

export const artSvg = (art: CardArt): string => {
  const { over, overFrom } = splitAtGlyphs(art);
  const cells = art.cells
    .map(
      ({ x, y, size }) =>
        `<rect class="cell" x="${Math.round(x - size / 2)}" y="${Math.round(y - size / 2)}" width="${Math.round(size)}" height="${Math.round(size)}" fill="${art.look.ink}"/>`,
    )
    .join('');
  return svgOf(`${layersSvg(over, overFrom)}${cells}${tanukiSvg()}`);
};

const glyphNodes = (layer: MaterialLayer | undefined): CardNode[] =>
  layer?.kind === 'glyphs'
    ? layer.glyphs.map(({ text, x, y, colour, alpha }) =>
        div(
          {
            ...mono(Math.round(22 * SCALE), colour),
            position: 'absolute',
            left: Math.round(x * SCALE),
            top: Math.round(y * SCALE),
            lineHeight: 1,
            letterSpacing: 0,
            opacity: Number(alpha.toFixed(2)),
          },
          text,
        ),
      )
    : [];

const art = ({ art: drawn, year }: ShareCardFigures): CardNode => {
  const { under, glyphs } = splitAtGlyphs(drawn);
  return div(
    { position: 'absolute', left: PAD, top: PAD, width: ART, height: ART, overflow: 'hidden', borderRadius: 4 },
    [
      image(svgOf(layersSvg(under, 0)), {}),
      ...glyphNodes(glyphs),
      image(artSvg(drawn), {}),
      div(
        {
          ...mono(18, drawn.look.label),
          position: 'absolute',
          left: 16,
          bottom: 16,
          padding: '4px 10px',
          letterSpacing: 1,
          backgroundColor: drawn.look.labelGround,
        },
        `rebased ${year}`,
      ),
    ],
  );
};

const valueRoom = ({ value, unit }: CardStat) => value.length + (unit ? unit.length + 1 : 0) * 0.45;

const valueSize = (stats: readonly CardStat[]) =>
  Math.min(...stats.map((stat) => fitted(60, STAT_ROOM, valueRoom(stat), 0.6)));

const stat =
  (size: number) =>
  ({ value, unit, label }: CardStat): CardNode =>
    div({ flexDirection: 'column', width: STAT_ROOM }, [
      div({ alignItems: 'baseline' }, [
        div(sans(size, 600), value),
        ...(unit
          ? [div({ ...sans(Math.round(size * 0.45)), color: MUTE, marginLeft: Math.round(size * 0.18) }, unit)]
          : []),
      ]),
      div({ ...sans(fitted(22, STAT_ROOM, label.length, 0.5)), color: MUTE, marginTop: 4, ...oneLine }, label),
    ]);

const STAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${INK}" d="M12 1.5l3.1 6.9 7.4.8-5.5 5 1.6 7.3L12 17.8l-6.6 3.7 1.6-7.3-5.5-5 7.4-.8z"/></svg>`;

// Neither GitLab font, as subset, has a star, so the tagline's is drawn.
const taglineOf = (tagline: string): CardNode => {
  const text = tagline.toUpperCase();
  const size = fitted(22, COLUMN - 32, text.length, 0.7);
  return div({ alignItems: 'center', marginTop: 4 }, [
    { type: 'img', props: { src: svgUri(STAR), width: size, height: size, style: { marginRight: 10 } } },
    div({ ...mono(size, INK), ...oneLine }, text),
  ]);
};

const column = ({ face, art: drawn }: ShareCardFigures): CardNode =>
  div(
    {
      position: 'absolute',
      left: PAD + ART + GAP,
      top: PAD,
      width: COLUMN,
      height: ART,
      flexDirection: 'column',
      justifyContent: 'space-between',
    },
    [
      div({ flexDirection: 'column' }, [
        div({ ...sans(fitted(56, COLUMN, face.handle.length, 0.56), 600), ...oneLine }, face.handle),
        ...(face.role ? [div({ ...mono(26, drawn.look.accent), marginTop: 20 }, face.role.toUpperCase())] : []),
        ...(face.tagline ? [taglineOf(face.tagline)] : []),
      ]),
      ...(face.stats.length ? [div({ gap: STAT_GAP }, face.stats.map(stat(valueSize(face.stats))))] : []),
      ...(face.since ? [div(mono(20, MUTE), face.since.toUpperCase())] : []),
    ],
  );

export const shareCard = (figures: ShareCardFigures): CardNode =>
  div({ width: '100%', height: '100%', position: 'relative', backgroundColor: COMPOSED_GROUND }, [
    art(figures),
    column(figures),
  ]);

export const shareCardSvg = (figures: ShareCardFigures, assets: ShareCardAssets): Promise<string> =>
  satori(shareCard(figures) as Parameters<typeof satori>[0], {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    fonts: [
      { name: 'GitLab Sans', data: assets.sansRegular, weight: 400, style: 'normal' },
      { name: 'GitLab Sans', data: assets.sansSemiBold, weight: 600, style: 'normal' },
      { name: 'GitLab Mono', data: assets.monoRegular, weight: 400, style: 'normal' },
    ],
  });
