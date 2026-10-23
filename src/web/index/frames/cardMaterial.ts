import type { ArchetypeKey } from '../archetype';
import { CARD_ACCENTS, CARD_SHADE, css, HAIRLINE_INK } from '../palette';
import { rng } from '../stageLayouts';
import { CARD_SIZE } from './cardScene';

export const GRAIN_SIZE = 160;

type Stop = readonly [offset: number, colour: string];

export type MaterialLayer =
  | { kind: 'fill'; colour: string }
  | { kind: 'linear'; from: readonly [number, number]; to: readonly [number, number]; stops: readonly Stop[] }
  | { kind: 'radial'; x: number; y: number; radius: number; inner: string; outer: string }
  | { kind: 'rects'; colour: string; rects: readonly (readonly [number, number, number, number])[] }
  | { kind: 'circle'; colour: string; x: number; y: number; radius: number }
  | { kind: 'dither'; cell: number; columns: number; light: string; dark: string; lit: readonly (0 | 1)[] }
  | {
      kind: 'glyphs';
      size: number;
      glyphs: readonly { text: string; x: number; y: number; colour: string; alpha: number }[];
    }
  | { kind: 'specks'; colour: string; specks: readonly { x: number; y: number; size: number; alpha: number }[] }
  | { kind: 'grain'; alpha: number; blend: 'overlay' | 'soft-light' };

const grain = (alpha: number, blend: 'overlay' | 'soft-light' = 'overlay'): MaterialLayer => ({
  kind: 'grain',
  alpha,
  blend,
});

const glow = (x: number, y: number, radius: number, [r, g, b]: readonly number[], alpha: number): MaterialLayer => ({
  kind: 'radial',
  x,
  y,
  radius,
  inner: `rgba(${r},${g},${b},${alpha})`,
  outer: `rgba(${r},${g},${b},0)`,
});

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const guardian = (): MaterialLayer[] => {
  const columns = 150;
  const lit: (0 | 1)[] = [];
  for (let y = 0; y < columns; y++) {
    for (let x = 0; x < columns; x++) {
      const u = x / columns;
      const v = y / columns;
      const t =
        0.5 +
        0.2 * Math.sin(u * 6.5 + v * 2) +
        0.12 * Math.sin(u * 17 - v * 4) +
        0.28 * (1 - Math.min(1, Math.hypot(u - 0.22, v - 0.18) * 1.5)) -
        0.18 * Math.max(0, u + v - 1.1);
      lit.push(Math.min(1, Math.max(0, t)) > ((BAYER[y & 3]?.[x & 3] ?? 0) + 0.5) / 16 ? 1 : 0);
    }
  }
  return [{ kind: 'dither', cell: 6, columns, light: '#eceff3', dark: '#4b525c', lit }, grain(0.35)];
};

const mentor = (): MaterialLayer[] => [
  {
    kind: 'linear',
    from: [0, 0],
    to: [CARD_SIZE, CARD_SIZE],
    stops: [
      [0, CARD_ACCENTS.mentor],
      [0.5, '#ff4f9a'],
      [1, '#5b3cff'],
    ],
  },
  glow(260, 200, 520, [255, 236, 170], 0.65),
  glow(820, 860, 520, [14, 6, 40], 0.7),
  grain(0.62),
  grain(0.25, 'soft-light'),
];

const EMBER = '#e03708';

const engine = (): MaterialLayer[] => [
  { kind: 'fill', colour: '#ff4a12' },
  {
    kind: 'rects',
    colour: EMBER,
    rects: [
      [60, 820, 40, 40],
      [100, 780, 40, 40],
      [140, 740, 40, 40],
      [180, 700, 40, 40],
      [220, 660, 40, 40],
      [770, 186, 36, 36],
      [838, 150, 24, 24],
    ],
  },
  { kind: 'circle', colour: EMBER, x: 796, y: 118, radius: 26 },
];

const pioneer = (): MaterialLayer[] => [
  { kind: 'fill', colour: '#2a0f3a' },
  glow(120, 140, 680, [255, 47, 168], 1),
  glow(800, 100, 660, [255, 74, 26], 1),
  glow(140, 860, 540, [122, 60, 255], 0.9),
  glow(700, 760, 360, [12, 4, 28], 0.5),
  glow(450, 420, 400, [255, 170, 100], 0.4),
  grain(0.62),
  grain(0.25, 'soft-light'),
];

const CODE = '{}<>/;=()[]';

const refactorer = (): MaterialLayer[] => {
  const draw = rng(77);
  const glyphs: { text: string; x: number; y: number; colour: string; alpha: number }[] = [];
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < 30; x++) {
      if (draw() < 0.34) continue;
      const alpha = 0.1 + draw() * 0.32;
      const colour = draw() < 0.12 ? CARD_ACCENTS.refactorer : '#c9cdf5';
      glyphs.push({ text: CODE.charAt(Math.floor(draw() * CODE.length)), x: x * 30 + 4, y: y * 30 + 3, colour, alpha });
    }
  }
  return [{ kind: 'fill', colour: css(CARD_SHADE) }, { kind: 'glyphs', size: 22, glyphs }, grain(0.28)];
};

const ICE = '#7be8ff';
const ROSE = '#ff9ae6';

const artisan = (): MaterialLayer[] => {
  const draw = rng(5);
  const specks = Array.from({ length: 1400 }, () => {
    const alpha = 0.15 + draw() * 0.7;
    return { x: draw() * CARD_SIZE, y: draw() * CARD_SIZE, size: 1 + draw() * 2, alpha };
  });
  return [
    {
      kind: 'linear',
      from: [0, CARD_SIZE],
      to: [CARD_SIZE, 0],
      stops: [
        [0, ICE],
        [0.18, ROSE],
        [0.36, '#ffe08a'],
        [0.52, '#8affc9'],
        [0.7, '#9d8cff'],
        [0.86, ROSE],
        [1, ICE],
      ],
    },
    {
      kind: 'linear',
      from: [0, 0],
      to: [CARD_SIZE, 320],
      stops: [
        [0, css(HAIRLINE_INK, 0)],
        [0.35, css(HAIRLINE_INK, 0.55)],
        [0.5, css(HAIRLINE_INK, 0)],
        [0.75, css(HAIRLINE_INK, 0.4)],
        [1, css(HAIRLINE_INK, 0)],
      ],
    },
    { kind: 'specks', colour: css(HAIRLINE_INK), specks },
    grain(0.55),
  ];
};

const unknown = (): MaterialLayer[] => [{ kind: 'fill', colour: '#1d1b26' }, grain(0.3)];

const RECIPES: Record<ArchetypeKey, () => MaterialLayer[]> = { guardian, mentor, engine, pioneer, refactorer, artisan };

const made = new Map<ArchetypeKey | null, readonly MaterialLayer[]>();

export const material = (key: ArchetypeKey | null): readonly MaterialLayer[] => {
  let layers = made.get(key);
  if (!layers) {
    layers = key ? RECIPES[key]() : unknown();
    made.set(key, layers);
  }
  return layers;
};

export const grainTile = (): Uint8ClampedArray<ArrayBuffer> => {
  const draw = rng(99);
  const pixels = new Uint8ClampedArray(GRAIN_SIZE * GRAIN_SIZE * 4);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels.fill(Math.floor(draw() * 255), index, index + 3);
    pixels[index + 3] = 255;
  }
  return pixels;
};
