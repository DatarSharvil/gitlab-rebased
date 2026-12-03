import { emblemLayers } from '~/web/components/readerCard/emblems';
import {
  type CardFaces,
  type CardFontFiles,
  cardFaces,
  drawingSvg,
  facesMeasure,
} from '~/web/components/rebased/cardSvg';
import { CARDS_EMBED, type Embed } from '~/web/components/sitePages';
import type { ShareCardFigures } from '~/web/figures/shareCard';
import { cardLabel, METAL, statRow, TANUKI_MARK } from '~/web/index/game/end/cardDrawing';
import { type CardFont, type Drawing, type Measure, type Op, textWidth } from '~/web/index/game/end/drawList';
import type { EndCard } from '~/web/index/game/end/endCard';
import { mixc } from '~/web/index/game/kitPalette';

const BODY = '#08080c';
const NIGHT = '#0b0a10';
const BONE = '#f4f1f8';
const DIM = 'rgba(244,241,248,.58)';
const RULE = 'rgba(244,241,248,.16)';

/** The strip sits under the Contributor Platform's banner: its width, radius and both of its palettes. */
export const STRIP = { width: 840, height: 120 } as const;
const PLATFORM = {
  light: { background: '#FFFFFF', border: '#D1D0D3', primary: '#171321', secondary: '#74717A' },
  dark: { background: '#18171c', border: '#45424D', primary: '#FFFFFF', secondary: '#A2A1A6' },
} as const;

const CARD = { width: 300, height: 414 } as const;
export const MINI_WIDTH = 128;
export const SHOWCASE_WIDTH = 200;
export const BADGE_SIDE = 64;
const SHEET_CARD = 200;
const SHEET_GAP = 13;
const SHEET_ROW = 4;

const INK = [
  [0, '#171321'],
  [0.3, '#3a3550'],
  [0.5, '#171321'],
  [0.75, '#2b2640'],
  [1, '#171321'],
] as const;

interface Faced {
  readonly faces: CardFaces;
  readonly measure: Measure;
}

const sans = (weight: CardFont['weight'], size: number): CardFont => ({ family: 'sans', weight, size });
const mono = (size: number): CardFont => ({ family: 'mono', weight: 500, size });

type Written = Extract<Op, { kind: 'text' }>;

const text = (said: string, x: number, y: number, font: CardFont, colour: string, spacing = 0): Written => ({
  kind: 'text',
  text: said,
  x,
  y,
  font,
  colour,
  spacing,
});

const fitted = (measure: Measure, said: string, size: number, room: number, spacing = 0): CardFont => {
  let font = sans(500, size);
  while (font.size > 10 && textWidth(measure, said, font, spacing * font.size) > room) font = sans(500, font.size - 1);
  return font;
};

const wrapped = (measure: Measure, said: string, font: CardFont, spacing: number, room: number): string[] => {
  const lines: string[] = [];
  for (const word of said.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && textWidth(measure, `${last} ${word}`, font, spacing) <= room) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else lines.push(word);
  }
  return lines;
};

const label = (measure: Measure, said: string, x: number, y: number, font: CardFont, colour: string, room: number) =>
  wrapped(measure, said.toUpperCase(), font, font.size * 0.05, room)
    .slice(0, 2)
    .map((line, i) => text(line, x, y + i * font.size * 1.3, font, colour, font.size * 0.05));

const foil = (card: EndCard, x: number, y: number, w: number, h: number, r: number): Op => ({
  kind: 'group',
  x: 0,
  y: 0,
  scale: 1,
  clip: { x, y, w, h, r },
  ops: [
    {
      kind: 'linear',
      from: [x, y],
      to: [x + w, y + h],
      stops: card.look.foil.map((colour, i, all) => [i / (all.length - 1), colour] as const),
      x,
      y,
      w,
      h,
    },
  ],
});

const artWell = (card: EndCard, x: number, y: number, w: number, h: number, r: number): Op[] => {
  const side = Math.min(w, h) * 0.8;
  return [
    {
      kind: 'group',
      x: 0,
      y: 0,
      scale: 1,
      clip: { x, y, w, h, r },
      ops: [
        {
          kind: 'radial',
          cx: x + w / 2,
          cy: y + h / 2,
          r: Math.max(w, h) * 0.75,
          stops: [
            [0, mixc(card.look.accent, BODY, 0.35)],
            [1, BODY],
          ],
          x,
          y,
          w,
          h,
        },
      ],
    },
    ...emblemLayers(card.archetype).map(
      (layer): Op => ({
        kind: 'path',
        d: layer.d,
        x: x + (w - side) / 2,
        y: y + (h - side) / 2,
        scale: side / 24,
        colour: layer.fill,
      }),
    ),
  ];
};

const metalName = (measure: Measure, card: EndCard, x: number, y: number, font: CardFont): Written => {
  const spacing = -font.size * 0.03;
  const width = textWidth(measure, card.role, font, spacing);
  const stops = METAL.map(([offset, colour]) => [offset, mixc(colour, card.look.metal, 0.2)] as const);
  return {
    ...text(card.role, x, y, font, BONE, spacing),
    gradient: { from: [x, y - font.size], to: [x + width, y], stops },
  };
};

const chips = (measure: Measure, card: EndCard, x: number, y: number, w: number, h: number): Op[] => {
  const chip = `rebased ${card.year}`;
  const font = mono(12);
  const { text: ink, background } = card.look.chip;
  return [
    { kind: 'fill', colour: background, x: x + 8, y: y + h - 32, w: textWidth(measure, chip, font, 1) + 16, h: 24 },
    text(chip, x + 16, y + h - 15, font, ink, 1),
    { kind: 'fill', colour: background, x: x + w - 38, y: y + 8, w: 30, h: 30 },
    { kind: 'path', d: TANUKI_MARK, x: x + w - 33.5, y: y + 15, scale: 21 / 164, colour: ink },
  ];
};

const frame = (card: EndCard): Op[] => [
  foil(card, 0, 0, CARD.width, CARD.height, 16),
  { kind: 'rrect', x: 0, y: 0, w: CARD.width, h: CARD.height, r: 16, stroke: 'rgba(255,255,255,.6)', lineWidth: 2 },
  {
    kind: 'rrect',
    x: 8,
    y: 8,
    w: CARD.width - 16,
    h: CARD.height - 16,
    r: 10,
    fill: BODY,
    stroke: 'rgba(255,255,255,.22)',
    lineWidth: 1.5,
  },
];

const footer = (measure: Measure, card: EndCard): Op[] => {
  const serial = `NO. ${card.serial}`;
  return [
    text(card.handle, 22, 402, mono(9), DIM, 0.6),
    text(serial, 278 - textWidth(measure, serial, mono(9), 0.6), 402, mono(9), DIM, 0.6),
  ];
};

const scaled = (ops: Op[], width: number): Drawing => {
  const scale = width / CARD.width;
  return { width, height: Math.round(CARD.height * scale), ops: [{ kind: 'group', x: 0, y: 0, scale, ops }] };
};

const miniDrawing = (measure: Measure, { card }: ShareCardFigures): Drawing =>
  scaled(
    [
      ...frame(card),
      ...artWell(card, 22, 22, 256, 256, 4),
      ...chips(measure, card, 22, 22, 256, 256),
      text(`ARCHETYPE ${card.look.roman} / VI`, 22, 304, mono(11), DIM, 1.5),
      metalName(measure, card, 20, 356, fitted(measure, card.role, 52, 260, -0.03)),
      text(card.tag.toUpperCase(), 22, 382, mono(11), card.look.accent, 1),
      { kind: 'fill', colour: RULE, x: 22, y: 390, w: 256, h: 1 },
      ...footer(measure, card),
    ],
    MINI_WIDTH,
  );

const showcaseDrawing = (measure: Measure, { card, picks }: ShareCardFigures): Drawing => {
  const ops: Op[] = [
    ...frame(card),
    ...artWell(card, 22, 22, 256, 196, 4),
    ...chips(measure, card, 22, 22, 256, 196),
    text(`ARCHETYPE ${card.look.roman} / VI`, 22, 240, mono(10), DIM, 1.5),
    metalName(measure, card, 20, 284, fitted(measure, card.role, 46, 260, -0.03)),
    text(card.tag.toUpperCase(), 22, 306, mono(10), card.look.accent, 1),
    { kind: 'fill', colour: RULE, x: 22, y: 318, w: 256, h: 1 },
  ];
  statRow(card, picks).forEach(({ value, label: name }, i) => {
    const x = 22 + i * 88;
    ops.push(text(value, x, 350, fitted(measure, value, 26, 80), BONE));
    ops.push(...label(measure, name, x, 366, mono(8), DIM, 80));
  });
  return scaled([...ops, ...footer(measure, card)], SHOWCASE_WIDTH);
};

const badgeDrawing = ({ card }: ShareCardFigures): Drawing => ({
  width: BADGE_SIDE,
  height: BADGE_SIDE,
  ops: [
    foil(card, 0, 0, BADGE_SIDE, BADGE_SIDE, 14),
    { kind: 'rrect', x: 0, y: 0, w: BADGE_SIDE, h: BADGE_SIDE, r: 14, stroke: 'rgba(255,255,255,.7)', lineWidth: 1.5 },
    ...artWell(card, 4, 4, 56, 56, 11),
  ],
});

const MARKED = {
  background: '#000001',
  border: '#000002',
  primary: '#000003',
  secondary: '#000004',
  accent: '#000005',
  metal: ['#000010', '#000011', '#000012', '#000013', '#000014'],
} as const;

const stripDrawing = (measure: Measure, { card, picks }: ShareCardFigures): Drawing => {
  const kicker = `REBASED ${card.year} · ARCHETYPE ${card.look.roman} / VI`;
  const name = fitted(measure, card.role, 50, 320, -0.03);
  const spacing = -name.size * 0.03;
  const ops: Op[] = [
    { kind: 'rrect', x: 0.5, y: 0.5, w: STRIP.width - 1, h: STRIP.height - 1, r: 8, fill: MARKED.background },
    {
      kind: 'rrect',
      x: 0.5,
      y: 0.5,
      w: STRIP.width - 1,
      h: STRIP.height - 1,
      r: 8,
      stroke: MARKED.border,
      lineWidth: 1,
    },
    foil(card, 0, 0, STRIP.width, 5, 0),
    foil(card, 18, 15, 92, 92, 10),
    ...artWell(card, 21, 18, 86, 86, 7),
    text(kicker, 132, 36, mono(11), MARKED.secondary, 1),
    text(card.tag.toUpperCase(), 146 + textWidth(measure, kicker, mono(11), 1), 36, mono(11), MARKED.accent, 1),
    {
      ...text(card.role, 130, 82, name, MARKED.primary, spacing),
      gradient: {
        from: [130, 82 - name.size],
        to: [130 + textWidth(measure, card.role, name, spacing), 82],
        stops: MARKED.metal.map((colour, i) => [i / (MARKED.metal.length - 1), colour] as const),
      },
    },
    text(`${card.handle}  ·  NO. ${card.serial}`, 132, 104, mono(11), MARKED.secondary, 0.6),
  ];
  statRow(card, picks).forEach(({ value, label: name }, i) => {
    const x = 486 + i * 118;
    ops.push(text(value, x, 70, fitted(measure, value, 30, 106), MARKED.primary));
    ops.push(...label(measure, name, x, 88, mono(9), MARKED.secondary, 106));
  });
  return { ...STRIP, ops };
};

const metalStops = (card: EndCard, ink: boolean) =>
  (ink ? INK : METAL).map(([, colour]) => mixc(colour, ink ? card.look.accent : card.look.metal, ink ? 0.25 : 0.2));

const schemeCss = (card: EndCard) => {
  const rules = (scheme: 'light' | 'dark') => {
    const palette = PLATFORM[scheme];
    const accent = scheme === 'light' ? mixc(card.look.accent, '#171321', 0.45) : card.look.accent;
    return [
      `.k-bg{fill:${palette.background}}.k-rule{stroke:${palette.border}}`,
      `.k-ink{fill:${palette.primary}}.k-dim{fill:${palette.secondary}}.k-accent{fill:${accent}}`,
      ...metalStops(card, scheme === 'light').map((colour, i) => `.k-metal${i}{stop-color:${colour}}`),
    ].join('');
  };
  return `${rules('light')}@media (prefers-color-scheme:dark){${rules('dark')}}`;
};

const schemed = (svg: string): string =>
  svg
    .replaceAll(`fill="${MARKED.background}"`, 'class="k-bg"')
    .replaceAll(`stroke="${MARKED.border}"`, 'class="k-rule"')
    .replaceAll(`fill="${MARKED.primary}"`, 'class="k-ink"')
    .replaceAll(`fill="${MARKED.secondary}"`, 'class="k-dim"')
    .replaceAll(`fill="${MARKED.accent}"`, 'class="k-accent"')
    .replace(
      /stop-color="(#00001\d)"/g,
      (_, colour: string) => `class="k-metal${MARKED.metal.indexOf(colour as never)}"`,
    );

// WCAG 2.2.2: an image with no controls stops moving within five seconds.
const SWEEP = { delay: 0.4, every: 1.5, times: 3 } as const;

const sweep = (id: string, width: number, height: number, r: number) => {
  const band = Math.max(40, width * 0.28);
  const from = `translateX(${-band * 1.5}px) skewX(-18deg)`;
  const to = `translateX(${width + band * 1.5}px) skewX(-18deg)`;
  return [
    `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/>`,
    '<stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>',
    `</linearGradient><clipPath id="${id}c"><rect width="${width}" height="${height}" rx="${r}"/></clipPath></defs>`,
    `<style>.${id}{transform:${from};animation:${id} ${SWEEP.every}s ease-out ${SWEEP.delay}s ${SWEEP.times} both}`,
    `@keyframes ${id}{0%{transform:${from}}66%,100%{transform:${to}}}`,
    `@media (prefers-reduced-motion:reduce){.${id}{animation:none;display:none}}</style>`,
    `<g clip-path="url(#${id}c)"><rect class="${id}" x="0" y="${-height}" width="${band}" height="${height * 3}" fill="url(#${id}g)"/></g>`,
  ].join('');
};

const escaped = (said: string) =>
  said.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const inside = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

const ided = (svg: string, prefix: string) =>
  svg.replace(/id="(d\d+)"/g, `id="${prefix}$1"`).replace(/url\(#(d\d+)\)/g, `url(#${prefix}$1)`);

const svgOf = (width: number, height: number, said: string, body: string) =>
  [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"`,
    ` role="img" aria-label="${escaped(said)}"><title>${escaped(said)}</title>${body}</svg>`,
  ].join('');

const part = (drawing: Drawing, faces: CardFaces, prefix: string, r: number) =>
  `${inside(ided(drawingSvg(drawing, faces), prefix))}${sweep(`shine-${prefix}`, drawing.width, drawing.height, r)}`;

const labelOf = ({ card, picks }: ShareCardFigures) => `Rebased ${card.year}: ${cardLabel(card, picks)}`;

const stripPart = ({ faces, measure }: Faced, figures: ShareCardFigures, prefix: string) =>
  `<style>${schemeCss(figures.card)}</style>${part(stripDrawing(measure, figures), faces, prefix, 8)}`;

const miniOps = (measure: Measure, figures: ShareCardFigures): Op[] => {
  const [group] = miniDrawing(measure, figures).ops;
  return group?.kind === 'group' ? group.ops : [];
};

const sheet = (faced: Faced, cards: readonly ShareCardFigures[]): string => {
  const [newest] = cards;
  if (newest === undefined) throw new Error('A sheet of cards needs a card');
  const cardHeight = Math.round((CARD.height * SHEET_CARD) / CARD.width);
  const rows = Math.ceil(cards.length / SHEET_ROW);
  const height = STRIP.height + 20 + rows * (cardHeight + SHEET_GAP) - SHEET_GAP;
  const placed = cards.map((figures, i) => {
    const drawing = scaled(miniOps(faced.measure, figures), SHEET_CARD);
    const x = (i % SHEET_ROW) * (SHEET_CARD + SHEET_GAP);
    const y = STRIP.height + 20 + Math.floor(i / SHEET_ROW) * (cardHeight + SHEET_GAP);
    return `<g transform="translate(${x} ${y})">${part(drawing, faced.faces, `c${i}`, 11)}</g>`;
  });
  const named = `Rebased cards of ${newest.card.handle}: ${cards.map(({ card }) => `${card.year}, the ${card.role}`).join('; ')}`;
  return svgOf(STRIP.width, height, named, `${stripPart(faced, newest, 's')}${placed.join('')}`);
};

const facing = new WeakMap<CardFontFiles, Faced>();

const facedBy = (assets: CardFontFiles): Faced => {
  const known = facing.get(assets);
  if (known) return known;
  const faces = cardFaces(assets);
  const faced = { faces, measure: facesMeasure(faces) };
  facing.set(assets, faced);
  return faced;
};

export const embedSvg = (embed: Embed, cards: readonly ShareCardFigures[], assets: CardFontFiles): string => {
  const faced = facedBy(assets);
  const [newest] = cards;
  if (newest === undefined) throw new Error('An embed needs a card');
  if (embed === CARDS_EMBED) return schemed(sheet(faced, cards));
  if (embed === 'strip.svg') {
    return schemed(svgOf(STRIP.width, STRIP.height, labelOf(newest), stripPart(faced, newest, 's')));
  }
  const drawing =
    embed === 'mini.svg'
      ? miniDrawing(faced.measure, newest)
      : embed === 'card.svg'
        ? showcaseDrawing(faced.measure, newest)
        : badgeDrawing(newest);
  const r = embed === 'badge.svg' ? 14 : (16 * drawing.width) / CARD.width;
  return svgOf(drawing.width, drawing.height, labelOf(newest), part(drawing, faced.faces, 'e', r));
};

export const noCardSvg = (assets: CardFontFiles, host: string): string => {
  const { faces, measure } = facedBy(assets);
  const drawing: Drawing = {
    ...STRIP,
    ops: [
      {
        kind: 'rrect',
        x: 0.5,
        y: 0.5,
        w: STRIP.width - 1,
        h: STRIP.height - 1,
        r: 8,
        fill: NIGHT,
        stroke: RULE,
        lineWidth: 1,
      },
      {
        kind: 'group',
        x: 0,
        y: 0,
        scale: 1,
        clip: { x: 0, y: 0, w: STRIP.width, h: 5, r: 0 },
        ops: [
          {
            kind: 'linear',
            from: [0, 0],
            to: [STRIP.width, 5],
            stops: [
              [0, '#b6f7d2'],
              [0.33, '#b5a8ff'],
              [0.66, '#fbc0ee'],
              [1, '#c2f7e0'],
            ],
            x: 0,
            y: 0,
            w: STRIP.width,
            h: 5,
          },
        ],
      },
      text('REBASED', 32, 48, mono(11), DIM, 1),
      text('Get your Rebased card', 30, 90, sans(500, 34), BONE),
      text(host, 808 - textWidth(measure, host, mono(12), 0.6), 90, mono(12), DIM, 0.6),
    ],
  };
  return svgOf(STRIP.width, STRIP.height, `Get your Rebased card at ${host}`, inside(drawingSvg(drawing, faces)));
};
