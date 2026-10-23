import { type ArchetypeKey, readArchetype } from '../archetype';
import { imprint, SYMBOL_NAMES } from '../imprint';
import { css, INK, shimmer } from '../palette';
import { cellKey, clamp, type FrameStage, type StageCells, smooth, smoother } from '../stage';
import { besideEyebrow } from './coverStage';
import { counted } from './frameCopy';
import type { YourMarkSources } from './yourMarkStage';

const ACCENTS: Record<ArchetypeKey, string> = {
  guardian: '#9fb6d6',
  mentor: '#ffb347',
  engine: '#ff6a3a',
  pioneer: '#ff5fa2',
  refactorer: '#d8f55a',
  artisan: '#c79bff',
};

export const CARD_SIZE = 900;
export const CARD_PITCH = 31;
export const CARD_SQUARE = 25;

const CENTRE = CARD_SIZE / 2;
const RING_SCALE = 0.62;

export interface CardLook {
  material: ArchetypeKey | null;
  accent: string;
  ink: string;
  label: string;
  labelGround: string;
}

const DARK_INK = { ink: '#0c0b12', label: '#0c0b12', labelGround: 'rgba(255,255,255,.62)' };
const LIGHT_INK = { ink: css(INK), label: css(INK), labelGround: 'rgba(21,20,27,.72)' };

export const CARD_LOOKS: Record<ArchetypeKey, CardLook> = {
  guardian: { material: 'guardian', accent: ACCENTS.guardian, ...DARK_INK },
  mentor: { material: 'mentor', accent: ACCENTS.mentor, ...DARK_INK },
  engine: { material: 'engine', accent: ACCENTS.engine, ...DARK_INK },
  pioneer: { material: 'pioneer', accent: ACCENTS.pioneer, ...DARK_INK },
  refactorer: { material: 'refactorer', accent: ACCENTS.refactorer, ...LIGHT_INK },
  artisan: { material: 'artisan', accent: ACCENTS.artisan, ...DARK_INK },
};

const NO_ARCHETYPE: CardLook = { material: null, accent: '#a99bf0', ...LIGHT_INK };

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

export const cardArt = (sources: YourMarkSources, count: number): CardArt => {
  const found = readArchetype(sources);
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

export const SHIMMER_START = -0.12;
export const SHIMMER_DONE = 1.18;
export const SHIMMER_MS = 4400;

export const shimmerWave = (played: number): number =>
  SHIMMER_START + (SHIMMER_DONE - SHIMMER_START) * smoother(played);

const SHIMMER_WIDTH = 0.07;

interface PaintedCell {
  x: number;
  y: number;
  width: number;
  height: number;
  colour: string;
  core: number;
}

export const cardPaint = (
  cells: readonly CardCell[],
  look: CardLook,
  wave: number | undefined,
  time = 0,
): PaintedCell[] =>
  cells.flatMap(({ x, y, size, along }) => {
    if (wave === undefined) return [{ x, y, width: size, height: size, colour: look.ink, core: 0 }];
    if (along >= wave) return [];
    const strength = Math.exp(-(((wave - along - 0.02) / SHIMMER_WIDTH) ** 2));
    if (strength <= 0.04) return [{ x, y, width: size, height: size, colour: look.ink, core: 0 }];
    return [
      {
        x,
        y,
        width: CARD_SQUARE * (1 - 0.15 * strength),
        height: CARD_SQUARE * (1 + 0.7 * strength),
        colour: css(shimmer(along + time * 0.1, strength)),
        core: 0.85 * strength,
      },
    ];
  });

const SHIMMER_AXIS = [Math.cos(0.61), Math.sin(0.61)] as const;
const SHEEN_REACH = 14 * 1.35 * CARD_PITCH;

export const cardSheen = (wave: number) => ({
  from: [CENTRE - SHIMMER_AXIS[0] * SHEEN_REACH, CENTRE - SHIMMER_AXIS[1] * SHEEN_REACH] as const,
  to: [CENTRE + SHIMMER_AXIS[0] * SHEEN_REACH, CENTRE + SHIMMER_AXIS[1] * SHEEN_REACH] as const,
  stops: [clamp(wave - 0.12), clamp(wave), clamp(wave + 0.12)] as const,
  peak: 0.45 * smooth((wave + 0.1) / 0.2) * (1 - smooth((wave - 0.85) / 0.3)),
});

export const cardKey = (cells: StageCells, ringShown: boolean): string[] =>
  cells.count
    ? [
        cellKey(cells),
        ...(ringShown
          ? ['in the ring, a square is a month you mostly shipped, an x one you mostly reviewed, a dot a quiet one']
          : []),
      ]
    : [];

export const yourCardStage = (previous: FrameStage | undefined): FrameStage => ({
  label: '',
  side: 'right',
  cells: previous?.cells ?? { count: 0, perCell: 1 },
  place: (_action, out) => {
    out.length = 0;
  },
  lead: besideEyebrow,
  scene: 'cleared',
});
