// CARDF from the 2026-11-20 handoff; the link preview keeps the kit's banner form, since previews crop a portrait card.
import { formatFigure } from '../../../components/figureFormat';
import { mixc } from '../kitPalette';
import type { ArchetypeLook } from './archetypeLooks';
import { type CardFont, type Drawing, type Measure, type Op, type Raster, textWidth } from './drawList';
import { emblemStill } from './emblemArt';
import { type CardFact, type EndCard, labelsOf, pickedStats, type StatKey, statPhrase } from './endCard';

export const CARD_SIZE = { width: 900, height: 1240 } as const;
export const BANNER_SIZE = { width: 1200, height: 630 } as const;

const BONE = '#f4f1f8';
const DIM = 'rgba(244,241,248,.58)';
const NIGHT = '#0b0a10';
const BODY = '#08080c';

export const TANUKI_MARK =
  'M167.074 64.7793L166.841 64.1749L143.707 3.82767C143.244 2.63983 142.412 1.63243 141.332 0.954495C140.254 0.264456 138.984 -0.0659 137.706 0.0109067C136.427 0.0729813 135.201 0.539752 134.204 1.34389C133.208 2.14802 132.492 3.24796 132.161 4.485L116.576 52.2476H53.3877L37.739 4.485C37.4045 3.25538 36.688 2.16384 35.6928 1.36798C34.691 0.574337 33.4674 0.111357 32.1912 0.0429868C30.915 -0.0253831 29.649 0.304231 28.5681 0.9863C27.4916 1.66763 26.6598 2.67393 26.1933 3.85948L3.07005 64.1749L2.8368 64.7793C-0.49254 73.4793 -0.903039 83.026 1.66719 91.9797C4.23743 100.933 9.64905 108.809 17.086 114.418L17.1603 114.471L17.3723 114.63L52.6031 141.008L70.033 154.198L80.6352 162.213C81.8779 163.156 83.3953 163.667 84.9555 163.667C86.5157 163.667 88.0331 163.156 89.2759 162.213L99.878 154.198L117.308 141.008L152.74 114.503L152.836 114.44C160.274 108.826 165.685 100.947 168.254 91.9888C170.822 83.0311 170.408 73.4811 167.074 64.7793Z';

const MARK_SIDE = 164;

const mono = (size: number): CardFont => ({ family: 'mono', weight: 500, size });
const sans = (weight: CardFont['weight'], size: number): CardFont => ({ family: 'sans', weight, size });

interface Segment {
  text: string;
  font: CardFont;
}

const STAR: CardFont['family'] = 'sans';

const starred = (text: string, size: number): Segment[] =>
  text.startsWith('★')
    ? [
        { text: '★', font: { family: STAR, weight: 600, size } },
        { text: text.slice(1), font: mono(size) },
      ]
    : [{ text, font: mono(size) }];

const plainStarred = (text: string, size: number): Segment[] => {
  const at = text.indexOf('★');
  if (at < 0) return [{ text, font: mono(size) }];
  return [{ text: text.slice(0, at), font: mono(size) }, ...starred(text.slice(at), size)];
};

const runWidth = (measure: Measure, segments: readonly Segment[], ls: number) =>
  segments.reduce(
    (sum, { text, font }, index) =>
      sum + textWidth(measure, text, font, font.size * ls) + (index > 0 ? font.size * ls : 0),
    0,
  );

const run = (
  measure: Measure,
  segments: readonly Segment[],
  x: number,
  y: number,
  colour: string,
  ls: number,
): Op[] => {
  let cx = x;
  return segments.flatMap(({ text, font }) => {
    if (!text) return [];
    const spacing = font.size * ls;
    const op: Op = { kind: 'text', text, x: cx, y, font, colour, spacing };
    cx += textWidth(measure, text, font, spacing) + spacing;
    return [op];
  });
};

const monoText = (measure: Measure, text: string, x: number, y: number, size: number, colour: string, ls = 0.14) =>
  run(measure, plainStarred(text, size), x, y, colour, ls);

const monoWidth = (measure: Measure, text: string, size: number, ls = 0.14) =>
  runWidth(measure, plainStarred(text, size), ls);

const mark = (x: number, y: number, w: number, colour: string): Op => ({
  kind: 'path',
  d: TANUKI_MARK,
  x,
  y,
  scale: w / MARK_SIDE,
  colour,
});

const W = CARD_SIZE.width;
const H = CARD_SIZE.height;

/** The art window, in card pixels. */
export const ART_WINDOW = { x: 52, y: 52, size: 796 } as const;

const FOIL_BLOCK = 4;
const BAY = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

const sampled = (ramp: readonly string[], t: number) => {
  const q = Math.max(0, Math.min(0.999, t)) * (ramp.length - 1);
  const i = Math.floor(q);
  return mixc(ramp[i] as string, ramp[i + 1] as string, q - i);
};

const foils = new Map<string, Raster>();

/** The foil: the whole card in 4 px blocks along the archetype's ramp, dithered toward white or deep violet. */
const foilRaster = (look: ArchetypeLook): Raster => {
  const known = foils.get(look.key);
  if (known) return known;
  const cols = W / FOIL_BLOCK;
  const rows = H / FOIL_BLOCK;
  const data = new Uint8ClampedArray(cols * rows * 4);
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      const x = bx * FOIL_BLOCK;
      const y = by * FOIL_BLOCK;
      let t = (x * 0.8 + y) / (W * 1.75) + 0.1 * Math.sin(((x - y) / W) * Math.PI * 3.2);
      t = ((t % 1) + 1) % 1;
      const bay = (((BAY[by & 3] as readonly number[])[bx & 3] as number) / 16 - 0.5) * 0.12;
      const hex = mixc(sampled(look.foil, t), bay > 0 ? '#ffffff' : '#3a2c7a', Math.abs(bay));
      const o = (by * cols + bx) * 4;
      data[o] = Number.parseInt(hex.slice(1, 3), 16);
      data[o + 1] = Number.parseInt(hex.slice(3, 5), 16);
      data[o + 2] = Number.parseInt(hex.slice(5, 7), 16);
      data[o + 3] = 255;
    }
  }
  const raster = { width: cols, height: rows, data };
  foils.set(look.key, raster);
  return raster;
};

export const METAL = [
  [0, '#ffffff'],
  [0.3, '#b4bccd'],
  [0.5, '#f2f4fa'],
  [0.75, '#8f98ab'],
  [1, '#e9ecf4'],
] as const;

const SHEEN = 0.11;
const sheen = (a: number): Op => ({
  kind: 'group',
  x: 0,
  y: 0,
  scale: 1,
  clip: { x: 0, y: 0, w: W, h: H, r: 36 },
  ops: [
    {
      kind: 'linear',
      from: [0, 0],
      to: [W, H],
      stops: [
        [0.26, 'rgba(255,255,255,0)'],
        [0.34, `rgba(255,255,255,${a})`],
        [0.4, 'rgba(255,255,255,0)'],
        [0.6, 'rgba(255,255,255,0)'],
        [0.64, `rgba(255,255,255,${a * 0.45})`],
        [0.68, 'rgba(255,255,255,0)'],
      ],
      x: 0,
      y: 0,
      w: W,
      h: H,
    },
  ],
});

const glint = (x: number, y: number, s: number): Op[] => [
  { kind: 'fill', colour: '#ffffff', x: x - 1, y: y - s, w: 3, h: s * 2 + 1 },
  { kind: 'fill', colour: '#ffffff', x: x - s, y: y - 1, w: s * 2 + 1, h: 3 },
  { kind: 'fill', colour: 'rgba(255,255,255,.5)', x: x - s * 2, y, w: s * 4 + 1, h: 1 },
  { kind: 'fill', colour: 'rgba(255,255,255,.5)', x, y: y - s * 2, w: 1, h: s * 4 + 1 },
];

export const artOf = (card: EndCard): Raster => emblemStill(card.archetype);

/** The chips over the art: the "rebased" tag bottom left and the tanuki top right, in card pixels. */
export const artChips = (card: EndCard, measure: Measure, ax: number, ay: number, aw: number): Op[] => {
  const label = `rebased ${card.year}`;
  const { text, background } = card.look.chip;
  return [
    {
      kind: 'fill',
      colour: background,
      x: ax + 28,
      y: ay + aw - 62,
      w: monoWidth(measure, label, 22, 0.08) + 28,
      h: 40,
    },
    ...monoText(measure, label, ax + 42, ay + aw - 34, 22, text, 0.08),
    { kind: 'fill', colour: background, x: ax + aw - 116, y: ay + 28, w: 88, h: 88 },
    mark(ax + aw - 99, ay + 45, 54, text),
  ];
};

export const statRow = (card: EndCard, picks: readonly StatKey[]): readonly CardFact[] =>
  card.facts ??
  pickedStats(card, picks).map(({ key, value }) => ({
    value: formatFigure(value),
    label: labelsOf(card)[key],
    said: statPhrase(key, value, labelsOf(card)[key]),
  }));

const fitted = (measure: Measure, text: string, size: number, room: number): CardFont => {
  let font = sans(500, size);
  while (font.size > 18 && textWidth(measure, text, font, 0) > room) font = sans(500, font.size - 2);
  return font;
};

const typeLine = (card: EndCard) => `ARCHETYPE ${card.look.roman} / VI  —  ${card.tag}`.toUpperCase();

const metalName = (measure: Measure, card: EndCard, x: number, y: number): Op[] => {
  const font = sans(500, 128);
  const spacing = -Math.round(128 * 0.04);
  const width = textWidth(measure, card.role, font, spacing);
  const stops = METAL.map(([offset, colour]) => [offset, mixc(colour, card.look.metal, 0.2)] as const);
  return [
    {
      kind: 'text',
      text: card.role,
      x,
      y,
      font,
      colour: BONE,
      spacing,
      gradient: { from: [x, y - 128], to: [x + width, y], stops },
    },
  ];
};

export const cardDrawing = (card: EndCard, picks: readonly StatKey[], measure: Measure, scale = 1): Drawing => {
  const { x: ax, y: ay, size: aw } = ART_WINDOW;
  const look = card.look;
  const ops: Op[] = [
    {
      kind: 'group',
      x: 0,
      y: 0,
      scale: FOIL_BLOCK,
      clip: { x: 0, y: 0, w: W / FOIL_BLOCK, h: H / FOIL_BLOCK, r: 36 / FOIL_BLOCK },
      ops: [{ kind: 'raster', raster: foilRaster(look), x: 0, y: 0, w: W / FOIL_BLOCK, h: H / FOIL_BLOCK }],
    },
    { kind: 'rrect', x: 0, y: 0, w: W, h: H, r: 36, stroke: 'rgba(255,255,255,.6)', lineWidth: 2 },
    {
      kind: 'rrect',
      x: 14,
      y: 14,
      w: W - 28,
      h: H - 28,
      r: 24,
      fill: BODY,
      stroke: 'rgba(255,255,255,.22)',
      lineWidth: 1.5,
    },
    {
      kind: 'group',
      x: 0,
      y: 0,
      scale: 1,
      clip: { x: ax, y: ay, w: aw, h: aw, r: 4 },
      ops: [{ kind: 'raster', raster: artOf(card), x: ax, y: ay, w: aw, h: aw, smooth: true }],
    },
    ...artChips(card, measure, ax, ay, aw),
    ...monoText(measure, typeLine(card), ax, ay + aw + 44, 14, DIM, 0.16),
    ...metalName(measure, card, ax - 4, ay + aw + 158),
    { kind: 'fill', colour: 'rgba(244,241,248,.16)', x: ax, y: 1090, w: aw, h: 1.5 },
  ];
  statRow(card, picks).forEach(({ value, label }, i) => {
    const x = ax + i * (aw / 3);
    ops.push({
      kind: 'text',
      text: value,
      x,
      y: 1152,
      font: fitted(measure, value, 42, aw / 3 - 20),
      colour: BONE,
      spacing: 0,
    });
    ops.push(...monoText(measure, label.toUpperCase(), x, 1178, 11, DIM, 0.1));
  });
  ops.push(...monoText(measure, card.handle, ax, H - 38, 12, DIM, 0.08));
  const serial = `NO. ${card.serial}`;
  ops.push(...monoText(measure, serial, W - ax - monoWidth(measure, serial, 12, 0.08), H - 38, 12, DIM, 0.08));
  ops.push(sheen(SHEEN), ...glint(W - 46, 46, 9));
  return {
    width: W * scale,
    height: H * scale,
    ops: [{ kind: 'group', x: 0, y: 0, scale, ops }],
  };
};

export const bannerDrawing = (card: EndCard, picks: readonly StatKey[], measure: Measure): Drawing => {
  const look = card.look;
  const ops: Op[] = [
    { kind: 'fill', colour: NIGHT, x: 0, y: 0, w: BANNER_SIZE.width, h: BANNER_SIZE.height },
    {
      kind: 'group',
      x: 0,
      y: 0,
      scale: 1,
      clip: { x: 620, y: 45, w: 540, h: 540, r: 4 },
      ops: [{ kind: 'raster', raster: artOf(card), x: 620, y: 45, w: 540, h: 540, smooth: true }],
    },
    ...monoText(measure, `Rebased ${card.year} · ${card.handle}`, 64, 78, 15, DIM, 0.08),
    { kind: 'text', text: 'The', x: 64, y: 220, font: sans(500, 110), colour: BONE, spacing: 0 },
    { kind: 'text', text: card.role, x: 64, y: 330, font: sans(500, 110), colour: BONE, spacing: 0 },
    ...monoText(
      measure,
      `the ${card.role.toLowerCase()} · ★ ${card.tag.toLowerCase()}`,
      64,
      372,
      14,
      look.accent,
      0.08,
    ),
    ...statRow(card, picks).flatMap(({ value, label }, i): Op[] => {
      const x = 64 + i * 180;
      return [
        { kind: 'text', text: value, x, y: 470, font: fitted(measure, value, 44, 170), colour: BONE, spacing: 0 },
        { kind: 'text', text: label, x, y: 496, font: sans(400, 15), colour: DIM, spacing: 0 },
      ];
    }),
    ...monoText(measure, `no. ${card.serial}`, 64, 580, 13, 'rgba(244,241,248,.5)', 0.06),
  ];
  return { ...BANNER_SIZE, ops };
};

export const cardLabel = (card: EndCard, picks: readonly StatKey[]) =>
  [
    [card.handle, `the ${card.role}`, card.tag.toLowerCase()].join(', '),
    statRow(card, picks)
      .map(({ said }) => said)
      .join(', '),
    card.since,
  ]
    .filter(Boolean)
    .join('. ');
