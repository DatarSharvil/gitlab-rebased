// Ported from kit 2026-11-08: the card, its beam and the link preview (game.js 1258-1277).
import { formatFigure } from '../../../components/figureFormat';
import { hexRGB } from '../../../components/hex';
import { GR, GSTOPS, LUT_SIZE, lutOf } from '../gateField';
import { bay, fbm } from '../kitDither';
import { clamp, mixc } from '../kitPalette';
import { cardPanel, cardPanelArgs } from './cardPanel';
import { type CardFont, type Drawing, type Measure, type Op, type Raster, textWidth } from './drawList';
import { type EndCard, STAT_LABELS, type StatKey } from './endCard';

export const CARD_SIZE = { width: 900, height: 1240 } as const;
export const BANNER_SIZE = { width: 1200, height: 630 } as const;

const BONE = '#f4f1f8';
const DIM = 'rgba(244,241,248,.6)';
const NIGHT = '#0b0a10';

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

export const beamRaster = (x0: number, y0: number, w: number, h: number, accent: string): Raster => {
  const K = LUT_SIZE;
  const cool = lutOf(GSTOPS.cool).map((c) => hexRGB(mixc(c, accent, 0.3)));
  const warm = lutOf(GSTOPS.warm).map((c) => hexRGB(mixc(c, accent, 0.3)));
  const ang = -0.72;
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const nx = -dy;
  const ny = dx;
  const cx = x0 + w * 0.58;
  const cy = y0 + h * 0.5;
  const hw = h * 0.42;
  const span = Math.hypot(w, h) * 0.5;
  const cols = Math.ceil(w / 3);
  const rows = Math.ceil(h / 3);
  const data = new Uint8ClampedArray(cols * rows * 4);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * 3;
      const y = y0 + j * 3;
      const px = x - cx;
      const py = y - cy;
      const al = px * dx + py * dy;
      const an = al / span;
      const pp = px * nx + py * ny;
      const hwl = hw * (1 - 0.25 * an * an) * (0.85 + 0.3 * fbm(al / 80 + 3.1, 0.7));
      const sv = (pp + (fbm(al / 120 + 0.4, pp / 7) - 0.5) * hwl * 0.5) / hwl;
      if (sv <= -GR || sv >= GR) continue;
      const gx = (x / 3) | 0;
      const gy = (y / 3) | 0;
      const v = ((sv / GR + 1) / 2) * (K - 1);
      const lo = Math.floor(v);
      const k = Math.min(K - 1, lo + (v - lo > bay(gx, gy) ? 1 : 0));
      const col = (clamp(0.4 + an * 0.8) > bay(gx + 2, gy + 1) ? warm : cool)[k];
      const cov = clamp((GR - Math.abs(sv)) / (GR - 0.6));
      if (!col || cov <= bay(gx + 1, gy + 3)) continue;
      data.set([col[0], col[1], col[2], Math.round(0.34 * 255)], (j * cols + i) * 4);
    }
  }
  return { width: cols, height: rows, data };
};

const beam = (x0: number, y0: number, w: number, h: number, accent: string): Op => {
  const raster = beamRaster(x0, y0, w, h, accent);
  return { kind: 'raster', raster, x: x0, y: y0, w: raster.width * 3, h: raster.height * 3 };
};

const beamCache = new Map<string, Op>();

const cachedBeam = (y0: number, accent: string): Op => {
  const key = `${y0}:${accent}`;
  const op = beamCache.get(key) ?? beam(0, y0, CARD_SIZE.width, CARD_SIZE.height - y0, accent);
  beamCache.set(key, op);
  return op;
};

export const cardDrawing = (card: EndCard, picks: readonly StatKey[], measure: Measure, scale = 1): Drawing => {
  const { width: cw, height: chh } = CARD_SIZE;
  const look = card.look;
  const ax = 36;
  const ay = 36;
  const aw = cw - 72;
  const fy = ay + aw;
  const label = `rebased ${card.year}`;
  const ops: Op[] = [
    { kind: 'fill', colour: NIGHT, x: 0, y: 0, w: cw, h: chh },
    cardPanel(ax, ay, aw, cardPanelArgs(look, card.monthly, card.changes)),
    {
      kind: 'fill',
      colour: look.labbg,
      x: ax + 28,
      y: ay + aw - 62,
      w: monoWidth(measure, label, 22, 0.08) + 28,
      h: 40,
    },
    ...monoText(measure, label, ax + 42, ay + aw - 34, 22, look.lab, 0.08),
    mark(ax + aw - 86, ay + 26, 56, look.lab),
    cachedBeam(fy, look.accent),
    ...(
      [
        [14, fy + 14],
        [cw - 23, fy + 14],
        [14, chh - 23],
        [cw - 23, chh - 23],
      ] as const
    ).map(([x, y]): Op => ({ kind: 'fill', colour: BONE, x, y, w: 9, h: 9 })),
  ];
  let y = fy + 104;
  ops.push({ kind: 'text', text: card.role, x: ax + 6, y, font: sans(600, 92), colour: BONE, spacing: -3 });
  const tag = `★ ${card.tag.toLowerCase()}`;
  ops.push(...monoText(measure, tag, cw - ax - 6 - monoWidth(measure, tag, 16, 0.06), y - 6, 16, DIM, 0.06));
  y += 46;
  ops.push({ kind: 'fill', colour: look.accent, x: ax + 6, y: y - 15, w: 16, h: 16 });
  ops.push(...monoText(measure, card.handle, ax + 34, y, 22, BONE, 0.02));
  const serial = `no. ${card.serial}`;
  ops.push(...monoText(measure, serial, cw - ax - 6 - monoWidth(measure, serial, 16, 0.06), y, 16, DIM, 0.06));
  y += 96;
  const col = (aw - 12) / 3;
  picks.forEach((key, i) => {
    const x = ax + 6 + i * col;
    const value = formatFigure(card.stats[key]);
    ops.push({ kind: 'text', text: value, x, y, font: sans(600, 64), colour: BONE, spacing: -2 });
    ops.push({ kind: 'text', text: STAT_LABELS[key], x, y: y + 34, font: sans(400, 20), colour: DIM, spacing: 0 });
  });
  ops.push(...monoText(measure, card.since, ax + 6, chh - 44, 16, DIM, 0.06));
  return {
    width: cw * scale,
    height: chh * scale,
    ops: [{ kind: 'group', x: 0, y: 0, scale, ops }],
  };
};

export const bannerDrawing = (card: EndCard, picks: readonly StatKey[], measure: Measure): Drawing => {
  const look = card.look;
  const role = card.role;
  const ops: Op[] = [
    { kind: 'fill', colour: NIGHT, x: 0, y: 0, ...{ w: BANNER_SIZE.width, h: BANNER_SIZE.height } },
    cardPanel(620, 45, 540, cardPanelArgs(look, card.monthly, card.changes)),
    ...monoText(measure, `Rebased ${card.year} · ${card.handle}`, 64, 78, 15, DIM, 0.08),
    { kind: 'text', text: 'The', x: 64, y: 220, font: sans(500, 110), colour: BONE, spacing: 0 },
    { kind: 'text', text: role, x: 64, y: 330, font: sans(500, 110), colour: BONE, spacing: 0 },
    ...monoText(measure, `the ${role.toLowerCase()} · ★ ${card.tag.toLowerCase()}`, 64, 372, 14, look.accent, 0.08),
    ...picks.flatMap((key, i): Op[] => {
      const x = 64 + i * 180;
      return [
        {
          kind: 'text',
          text: formatFigure(card.stats[key]),
          x,
          y: 470,
          font: sans(500, 44),
          colour: BONE,
          spacing: 0,
        },
        { kind: 'text', text: STAT_LABELS[key], x, y: 496, font: sans(400, 15), colour: DIM, spacing: 0 },
      ];
    }),
    ...monoText(measure, `no. ${card.serial}`, 64, 580, 13, 'rgba(244,241,248,.5)', 0.06),
  ];
  return { ...BANNER_SIZE, ops };
};

export const cardLabel = (card: EndCard, picks: readonly StatKey[]) =>
  [
    `${card.handle}, the ${card.role}, ${card.tag.toLowerCase()}`,
    picks.map((key) => `${formatFigure(card.stats[key])} ${STAT_LABELS[key]}`).join(', '),
    card.since,
  ].join('. ');
