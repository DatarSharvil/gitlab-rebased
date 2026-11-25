// PROTOTYPE, not for merging: the private year's card in three takes.
import type { CardFact, CardTake } from '../../privateYear.prototype';
import {
  ART_WINDOW,
  artChips,
  artOf,
  BODY,
  BONE,
  CARD_SIZE,
  DIM,
  FOIL_BLOCK,
  foilRaster,
  glint,
  metalName,
  monoText,
  monoWidth,
  SHEEN,
  sheen,
  typeLine,
} from './cardDrawing';
import type { CardFont, Drawing, Measure, Op } from './drawList';
import { textWidth } from './drawList';
import type { EndCard } from './endCard';

const W = CARD_SIZE.width;
const H = CARD_SIZE.height;

export interface ArtBox {
  x: number;
  y: number;
  size: number;
}

export const LEDGER_ART: ArtBox = { x: 160, y: 52, size: 580 };

export const artBoxOf = (take: CardTake): ArtBox => (take === 'ledger' ? LEDGER_ART : ART_WINDOW);

const sans = (weight: CardFont['weight'], size: number): CardFont => ({ family: 'sans', weight, size });

const fitted = (measure: Measure, text: string, weight: CardFont['weight'], size: number, room: number) => {
  let font = sans(weight, size);
  while (font.size > 18 && textWidth(measure, text, font, 0) > room) font = sans(weight, font.size - 2);
  return font;
};

const stamps = (card: EndCard, facts: readonly CardFact[], measure: Measure, box: ArtBox): Op[] => {
  const { text, background } = card.look.chip;
  return facts.flatMap(({ stamp }, i): Op[] => {
    const label = stamp.toUpperCase();
    const y = box.y + 28 + i * 52;
    return [
      { kind: 'fill', colour: background, x: box.x + 28, y, w: monoWidth(measure, label, 20, 0.08) + 28, h: 40 },
      ...monoText(measure, label, box.x + 42, y + 27, 20, text, 0.08),
    ];
  });
};

export const privateArtChips = (
  card: EndCard,
  facts: readonly CardFact[],
  take: CardTake,
  measure: Measure,
  box: ArtBox,
): Op[] => [
  ...artChips(card, measure, box.x, box.y, box.size),
  ...(take === 'stamps' ? stamps(card, facts, measure, box) : []),
];

const cells = (facts: readonly CardFact[], measure: Measure): Op[] => {
  const { x: ax, size: aw } = ART_WINDOW;
  return [
    { kind: 'fill', colour: 'rgba(244,241,248,.16)', x: ax, y: 1090, w: aw, h: 1.5 },
    ...facts.flatMap(({ label, value }, i): Op[] => {
      const x = ax + i * (aw / 3);
      return [
        {
          kind: 'text',
          text: value,
          x,
          y: 1152,
          font: fitted(measure, value, 500, 42, aw / 3 - 20),
          colour: BONE,
          spacing: 0,
        },
        ...monoText(measure, label.toUpperCase(), x, 1178, 11, DIM, 0.1),
      ];
    }),
  ];
};

const ledger = (facts: readonly CardFact[], measure: Measure): Op[] => {
  const left = 52;
  const right = W - 52;
  return facts.flatMap(({ label, value }, i): Op[] => {
    const y = 900 + i * 80;
    const font = fitted(measure, value, 500, 40, right - left - 220);
    return [
      ...monoText(measure, label.toUpperCase(), left, y, 14, DIM, 0.16),
      {
        kind: 'text',
        text: value,
        x: right - textWidth(measure, value, font, 0),
        y: y + 2,
        font,
        colour: BONE,
        spacing: 0,
      },
      { kind: 'fill', colour: 'rgba(244,241,248,.16)', x: left, y: y + 26, w: right - left, h: 1.5 },
    ];
  });
};

export const privateCardDrawing = (
  card: EndCard,
  facts: readonly CardFact[],
  take: CardTake,
  measure: Measure,
  scale = 1,
): Drawing => {
  const box = artBoxOf(take);
  const nameY = take === 'ledger' ? box.y + box.size + 165 : take === 'stamps' ? 1090 : box.y + box.size + 158;
  const typeY = take === 'ledger' ? box.y + box.size + 40 : take === 'stamps' ? 948 : box.y + box.size + 44;
  const textX = take === 'ledger' ? 52 : box.x;
  const ops: Op[] = [
    {
      kind: 'group',
      x: 0,
      y: 0,
      scale: FOIL_BLOCK,
      clip: { x: 0, y: 0, w: W / FOIL_BLOCK, h: H / FOIL_BLOCK, r: 36 / FOIL_BLOCK },
      ops: [{ kind: 'raster', raster: foilRaster(card.look), x: 0, y: 0, w: W / FOIL_BLOCK, h: H / FOIL_BLOCK }],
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
      clip: { x: box.x, y: box.y, w: box.size, h: box.size, r: 4 },
      ops: [{ kind: 'raster', raster: artOf(card), x: box.x, y: box.y, w: box.size, h: box.size, smooth: true }],
    },
    ...privateArtChips(card, facts, take, measure, box),
    ...monoText(measure, typeLine(card), textX, typeY, 14, DIM, 0.16),
    ...metalName(measure, card, textX - 4, nameY),
    ...(take === 'cells' ? cells(facts, measure) : take === 'ledger' ? ledger(facts, measure) : []),
    ...monoText(measure, card.handle, 52, H - 38, 12, DIM, 0.08),
  ];
  const serial = `NO. ${card.serial}`;
  ops.push(...monoText(measure, serial, W - 52 - monoWidth(measure, serial, 12, 0.08), H - 38, 12, DIM, 0.08));
  ops.push(sheen(SHEEN), ...glint(W - 46, 46, 9));
  return { width: W * scale, height: H * scale, ops: [{ kind: 'group', x: 0, y: 0, scale, ops }] };
};
