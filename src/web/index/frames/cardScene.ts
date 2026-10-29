import { type ArchetypeFigures, type ArchetypeKey, archetype } from '../archetype';
import { imprint, RING_SCALE, SHIMMER_AXIS, SHIMMER_REACH, SYMBOL_NAMES, shimmerStrength } from '../imprint';
import {
  CARD_ACCENTS,
  CARD_INK,
  CARD_SHADE,
  css,
  HAIRLINE_INK,
  INK as INK_RGB,
  MONO,
  MUTED_INK,
  NO_ARCHETYPE_ACCENT,
  shimmer,
} from '../palette';
import { clamp, smooth } from '../stage';
import type { StoryFigures } from '../storyFigures';
import type { MaterialLayer } from './cardMaterial';
import { counted } from './frameCopy';
import type { CardFace } from './yourCardFrame';

export const CARD_SIZE = 900;
const CARD_PITCH = 31;
const CARD_SQUARE = 25;

const CENTRE = CARD_SIZE / 2;
const INK = css(INK_RGB);
const MUTE = css(MUTED_INK);

export interface CardLook {
  material: ArchetypeKey | null;
  accent: string;
  ink: string;
  label: string;
  labelGround: string;
}

const DARK_INK = { ink: css(CARD_INK), label: css(CARD_INK), labelGround: css(HAIRLINE_INK, 0.62) };
const LIGHT_INK = { ink: INK, label: INK, labelGround: css(CARD_SHADE, 0.72) };

const CARD_LOOKS: Record<ArchetypeKey, CardLook> = {
  guardian: { material: 'guardian', accent: CARD_ACCENTS.guardian, ...DARK_INK },
  mentor: { material: 'mentor', accent: CARD_ACCENTS.mentor, ...DARK_INK },
  engine: { material: 'engine', accent: CARD_ACCENTS.engine, ...DARK_INK },
  pioneer: { material: 'pioneer', accent: CARD_ACCENTS.pioneer, ...DARK_INK },
  refactorer: { material: 'refactorer', accent: CARD_ACCENTS.refactorer, ...LIGHT_INK },
  artisan: { material: 'artisan', accent: CARD_ACCENTS.artisan, ...DARK_INK },
};

const NO_ARCHETYPE: CardLook = { material: null, accent: NO_ARCHETYPE_ACCENT, ...LIGHT_INK };

interface CardCell {
  x: number;
  y: number;
  size: number;
  along: number;
}

export interface CardArt {
  cells: CardCell[];
  look: CardLook;
  ringShown: boolean;
  label: string;
}

export type YourMarkSources = ArchetypeFigures & Pick<StoryFigures, 'monthlyMerges' | 'monthlyReviews'>;

export const cardArt = (sources: YourMarkSources, count: number): CardArt => {
  const found = archetype(sources);
  const drawn = imprint({ ...sources, archetype: found?.key ?? null }, count);
  const ringShown = drawn.some(({ ring }) => ring);
  const shape = found ? `${found.title}’s ${SYMBOL_NAMES[found.key]}` : undefined;
  const what = !shape
    ? 'a ring of your twelve months'
    : ringShown
      ? `${shape} inside a ring of your twelve months`
      : shape;
  return {
    cells: drawn.map(({ x, y, ring, along }) => ({
      x: CENTRE + x * CARD_PITCH,
      y: CENTRE + y * CARD_PITCH,
      size: ring ? CARD_SQUARE * RING_SCALE : CARD_SQUARE,
      along,
    })),
    look: found ? CARD_LOOKS[found.key] : NO_ARCHETYPE,
    ringShown,
    label: drawn.length
      ? `Your imprint card: ${what}, in ${counted(drawn.length, 'square')}`
      : 'Your imprint card, with no merged work on it yet',
  };
};

interface PaintedCell {
  x: number;
  y: number;
  width: number;
  height: number;
  colour: string;
}

export const cardPaint = (
  cells: readonly CardCell[],
  look: CardLook,
  wave: number | undefined,
  time = 0,
): PaintedCell[] =>
  cells.flatMap(({ x, y, size, along }): PaintedCell[] => {
    const settled = { x, y, width: size, height: size, colour: look.ink };
    if (wave === undefined) return [settled];
    if (along >= wave) return [];
    const strength = shimmerStrength(wave, along);
    if (!strength) return [settled];
    return [
      {
        x,
        y,
        width: CARD_SQUARE * (1 - 0.15 * strength),
        height: CARD_SQUARE * (1 + 0.7 * strength),
        colour: css(shimmer(along + time * 0.1, strength)),
      },
      { x, y, width: CORE, height: CORE, colour: css(CARD_INK, 0.85 * strength) },
    ];
  });

const CORE = 4;

const SHEEN_REACH = SHIMMER_REACH * CARD_PITCH;

export const cardSheen = (wave: number): Extract<MaterialLayer, { kind: 'linear' }> => {
  const peak = 0.45 * smooth((wave + 0.1) / 0.2) * (1 - smooth((wave - 0.85) / 0.3));
  const clear = css(HAIRLINE_INK, 0);
  return {
    kind: 'linear',
    from: [CENTRE - SHIMMER_AXIS[0] * SHEEN_REACH, CENTRE - SHIMMER_AXIS[1] * SHEEN_REACH],
    to: [CENTRE + SHIMMER_AXIS[0] * SHEEN_REACH, CENTRE + SHIMMER_AXIS[1] * SHEEN_REACH],
    stops: [
      [clamp(wave - 0.12), clear],
      [clamp(wave), css(HAIRLINE_INK, peak)],
      [clamp(wave + 0.12), clear],
    ],
  };
};

export const TANUKI_VIEW = { x: 96, y: 97, width: 188, height: 186 } as const;
export const TANUKI_PATH =
  'M282.83,170.73l-.27-.69-26.14-68.22a6.81,6.81,0,0,0-2.69-3.24,7,7,0,0,0-8,.43,7,7,0,0,0-2.32,3.52l-17.65,54H154.29l-17.65-54A6.86,6.86,0,0,0,134.32,99a7,7,0,0,0-8-.43,6.87,6.87,0,0,0-2.69,3.24L97.44,170l-.26.69a48.54,48.54,0,0,0,16.1,56.1l.09.07.24.17,39.82,29.82,19.7,14.91,12,9.06a8.07,8.07,0,0,0,9.76,0l12-9.06,19.7-14.91,40.06-30,.1-.08A48.56,48.56,0,0,0,282.83,170.73Z';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const TANUKI_WIDTH = Math.round(CARD_SIZE * 0.05);
const TANUKI_INSET = Math.round(CARD_SIZE * 0.04);

export const TANUKI: Box = {
  x: CARD_SIZE - TANUKI_INSET - TANUKI_WIDTH,
  y: TANUKI_INSET,
  width: TANUKI_WIDTH,
  height: (TANUKI_WIDTH * TANUKI_VIEW.height) / TANUKI_VIEW.width,
};

export const cardLabel = (year: string): string => `rebased ${year}`;

const COMPOSED_WIDTH = 980;
const PAD = 40;
const INNER = COMPOSED_WIDTH - PAD * 2;
const TOP = PAD + CARD_SIZE + 46;
const PER_ROW = 3;
const COLUMN = INNER / PER_ROW;
const COLUMN_ROOM = COLUMN - 20;
const ROW = 128;
const UNDER = 42;
const SINCE_GAP = 96;
const FOOT = 64;

type CardFamily = 'sans' | 'mono';

export interface CardText {
  text: string;
  x: number;
  y: number;
  size: number;
  weight: 400 | 500;
  family: CardFamily;
  spacing: number;
  colour: string;
  align: 'left' | 'right';
  baseline: 'alphabetic' | 'middle';
}

interface ComposedStat {
  value: CardText;
  unit?: CardText;
  label: CardText;
}

export interface CardComposition {
  width: number;
  height: number;
  art: { x: number; y: number; size: number };
  tanuki: Box;
  labelGround: Box & { colour: string };
  avatar: { x: number; y: number; size: number; radius: number };
  stats: ComposedStat[];
  texts: CardText[];
}

export type Measure = (text: string, font: string, spacing: number) => number;

const FAMILIES: Record<CardFamily, string> = {
  sans: "'GitLab Sans', system-ui, sans-serif",
  mono: MONO,
};

export const cardFont = ({ weight, size, family }: Pick<CardText, 'weight' | 'size' | 'family'>): string =>
  `${weight} ${size}px ${FAMILIES[family]}`;

const widthOf = (measure: Measure, text: Pick<CardText, 'text' | 'weight' | 'size' | 'family' | 'spacing'>) =>
  measure(text.text, cardFont(text), text.spacing);

const STEP = 0.94;
const FLOOR = 0.4;

const fitted = (size: number, room: number, widths: (size: number) => number) => {
  let tried = size;
  while (widths(tried) > room && tried > size * FLOOR) tried = Math.round(tried * STEP * 10) / 10;
  return tried;
};

const text = (fields: Partial<CardText> & Pick<CardText, 'text' | 'x' | 'y' | 'size'>): CardText => ({
  weight: 400,
  family: 'sans',
  spacing: 0,
  colour: INK,
  align: 'left',
  baseline: 'alphabetic',
  ...fields,
});

const composeStat = (
  { value, unit, label }: CardFace['stats'][number],
  index: number,
  top: number,
  measure: Measure,
): ComposedStat => {
  const x = PAD + (index % PER_ROW) * COLUMN;
  const y = top + Math.floor(index / PER_ROW) * ROW;
  const tail = unit ? ` ${unit}` : '';
  const scale =
    fitted(70, COLUMN_ROOM, (size) => {
      const head = widthOf(measure, { text: value, weight: 500, size, family: 'sans', spacing: 0 });
      return (
        head +
        (tail ? widthOf(measure, { text: tail, weight: 400, size: (size * 30) / 70, family: 'sans', spacing: 0 }) : 0)
      );
    }) / 70;
  const drawn = text({ text: value, x, y, size: 70 * scale, weight: 500 });
  const labelSize = fitted(27, COLUMN_ROOM, (size) =>
    widthOf(measure, { text: label, weight: 400, size, family: 'sans', spacing: 0 }),
  );
  return {
    value: drawn,
    ...(tail ? { unit: text({ text: tail, x: x + widthOf(measure, drawn), y, size: 30 * scale, colour: MUTE }) } : {}),
    label: text({ text: label, x, y: y + UNDER, size: labelSize, colour: MUTE }),
  };
};

export const composeCard = (face: CardFace, look: CardLook, year: string, measure: Measure): CardComposition => {
  const label = text({
    text: cardLabel(year),
    x: PAD + 38,
    y: PAD + CARD_SIZE - 45,
    size: 24,
    weight: 500,
    family: 'mono',
    spacing: 1,
    colour: look.label,
    baseline: 'middle',
  });

  const handleRoom = COMPOSED_WIDTH - PAD - (PAD + 54);
  const handle = text({
    text: face.handle,
    x: PAD + 54,
    y: TOP + 38,
    weight: 500,
    size: fitted(54, handleRoom, (size) =>
      widthOf(measure, { text: face.handle, weight: 500, size, family: 'sans', spacing: 0 }),
    ),
  });

  const roleY = TOP + 96;
  const role = face.role
    ? text({
        text: face.role.toUpperCase(),
        x: PAD,
        y: roleY,
        size: 27,
        weight: 500,
        family: 'mono',
        spacing: 2.4,
        colour: look.accent,
      })
    : undefined;
  const taglineText = face.tagline ? `★ ${face.tagline}`.toUpperCase() : '';
  const taglineRoom = INNER - (role ? widthOf(measure, role) + 24 : 0);
  const tagline = taglineText
    ? text({
        text: taglineText,
        x: COMPOSED_WIDTH - PAD,
        y: roleY,
        weight: 500,
        family: 'mono',
        spacing: 2.4,
        align: 'right',
        size: fitted(27, taglineRoom, (size) =>
          widthOf(measure, { text: taglineText, weight: 500, size, family: 'mono', spacing: 2.4 }),
        ),
      })
    : undefined;

  const statsTop = role || tagline ? TOP + 210 : TOP + 152;
  const stats = face.stats.map((stat, index) => composeStat(stat, index, statsTop, measure));
  const rows = Math.ceil(stats.length / PER_ROW);
  const bottom = rows ? statsTop + (rows - 1) * ROW + UNDER : role || tagline ? roleY : handle.y;
  const since = face.since
    ? text({
        text: face.since.toUpperCase(),
        x: PAD,
        y: bottom + SINCE_GAP,
        size: 26,
        family: 'mono',
        spacing: 2,
        colour: MUTE,
      })
    : undefined;

  return {
    width: COMPOSED_WIDTH,
    height: (since ? since.y : bottom) + FOOT,
    art: { x: PAD, y: PAD, size: CARD_SIZE },
    tanuki: { ...TANUKI, x: PAD + TANUKI.x, y: PAD + TANUKI.y },
    labelGround: {
      x: PAD + 26,
      y: PAD + CARD_SIZE - 66,
      width: widthOf(measure, label) + 24,
      height: 40,
      colour: look.labelGround,
    },
    avatar: { x: PAD, y: TOP, size: 36, radius: 5 },
    stats,
    texts: [
      label,
      handle,
      ...(role ? [role] : []),
      ...(tagline ? [tagline] : []),
      ...stats.flatMap(({ value, unit, label: under }) => [value, ...(unit ? [unit] : []), under]),
      ...(since ? [since] : []),
    ],
  };
};
