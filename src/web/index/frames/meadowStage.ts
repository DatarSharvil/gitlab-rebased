import { INK, type Rgb } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, clamp, type FrameStage, type StageMark, type StageMoment } from '../stage';
import type { Rhythm } from './meadowFrame';

const AWAKE: Record<Rhythm, string> = {
  morning: 'the morning birds are awake',
  afternoon: 'the afternoon butterflies are awake',
  evening: 'the evening fireflies are awake',
  steady: 'every creature is awake',
  new: 'the creatures are only stirring',
};

type Part = 'morning' | 'afternoon' | 'evening';

type Cells = readonly (readonly [x: number, y: number])[];

const PARTS = [
  { part: 'morning', label: 'Morning', column: -28 },
  { part: 'afternoon', label: 'Afternoon', column: 0 },
  { part: 'evening', label: 'Evening', column: 28 },
] as const satisfies readonly { part: Part; label: string; column: number }[];

const SLOTS: Cells = [
  [-6, -37],
  [3, -44],
  [8, -34],
  [-8, -26],
  [1, -28],
];

const BIRD_UP: Cells = [
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 1],
  [4, 0],
];
const BIRD_DOWN: Cells = [
  [0, 2],
  [1, 1],
  [2, 0],
  [3, 1],
  [4, 2],
];
const BIRD_RESTING: Cells = [
  [0, 1],
  [1, 0],
  [1, 1],
  [2, 1],
  [3, 1],
];
const WINGS_OPEN: Cells = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 0],
  [2, 1],
  [2, 2],
  [3, 0],
  [4, 0],
  [3, 1],
  [4, 1],
];
const WINGS_SHUT: Cells = [
  [2, 0],
  [2, 1],
  [2, 2],
  [1, 1],
  [3, 1],
];
const GLOW: Cells = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];
const HALO: Cells = Array.from(
  { length: 49 },
  (_, index) => [(index % 7) - 3, Math.floor(index / 7) - 3] as const,
).filter(([x, y]) => Math.abs(x) + Math.abs(y) >= 2 && Math.abs(x) + Math.abs(y) <= 3);

const INKS = {
  bird: [232, 227, 247],
  wing: [231, 169, 211],
  lavenderWing: [185, 163, 240],
  firefly: [255, 201, 166],
  spark: [255, 226, 194],
  resting: [111, 105, 144],
  ember: [94, 88, 120],
  wood: [90, 75, 92],
} as const satisfies Record<string, Rgb>;

const LABEL_Y = ROAD_LEVEL - 2.3;
const DIM_LABEL = 0.45;
const RESTING_ALPHA = 0.55;
const FLIGHT = { span: 16, seconds: 9, beat: 0.36, phases: [0, 0.35, 0.55, 0.1, 0.65] };

const FENCES = [
  { from: -11, to: -9 },
  { from: 8.6, to: 10.8 },
] as const;
const FENCE = { posts: 9, rails: [-7, -4], top: -9, bottom: -2 } as const;

const cell = (value: number) => Math.round(value) * ART;

const BLOCK: Cells = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

const dots = (cells: Cells, colour: Rgb, alpha = 1): ArtPixel[] =>
  cells.flatMap(([x, y]) => BLOCK.map(([dx, dy]) => ({ x: 2 * x + dx, y: 2 * y + dy, colour, alpha })));

const creature = (x: number, y: number, pixels: ArtPixel[], alpha: number): StageMark => ({
  kind: 'pixels',
  x: cell(x),
  y: ROAD_LEVEL + cell(y),
  colour: INK,
  alpha,
  pixels,
});

const awake = (part: Part, slot: number, column: number, [x, y]: readonly [number, number], time: number) => {
  if (part === 'morning') {
    const flight = (time / FLIGHT.seconds + (FLIGHT.phases[slot] ?? 0)) % 1;
    const rise = 0.3 + 0.7 * Math.sqrt(Math.max(0, Math.sin(Math.PI * flight)));
    const flap = Math.floor(time / FLIGHT.beat + slot * 0.7) % 2;
    return creature(
      column - FLIGHT.span / 2 + FLIGHT.span * flight,
      y,
      dots(flap ? BIRD_DOWN : BIRD_UP, INKS.bird),
      rise,
    );
  }
  if (part === 'afternoon') {
    const drift = [Math.sin(time / 0.76 + slot * 1.9) * 2.6, Math.cos(time / 0.98 + slot * 1.3) * 2];
    const open = Math.floor(time / 0.28 + slot) % 2 === 0;
    const wing = slot % 2 ? INKS.lavenderWing : INKS.wing;
    return creature(column + x + drift[0], y + drift[1], dots(open ? WINGS_OPEN : WINGS_SHUT, wing), 1);
  }
  const drift = [Math.sin(time / 2.3 + slot * 2.1) * 1.6, Math.cos(time / 2.7 + slot * 1.4) * 1.3];
  const pulse = 0.5 + 0.5 * Math.sin(time / 0.85 + slot * 1.9);
  return creature(
    column + x + drift[0],
    y + drift[1],
    [
      ...dots(HALO, INKS.firefly, 0.05 + 0.1 * pulse),
      ...dots(GLOW, INKS.firefly, 0.5 * pulse),
      ...dots([[0, 0]], INKS.spark, 0.6 + 0.4 * pulse),
    ],
    1,
  );
};

const RESTING: Record<Part, ArtPixel[]> = {
  morning: dots(BIRD_RESTING, INKS.resting, RESTING_ALPHA),
  afternoon: dots(WINGS_SHUT, INKS.resting, RESTING_ALPHA),
  evening: dots([[0, 0]], INKS.ember, 0.6),
};

const wakes = (rhythm: Rhythm, part: Part) => rhythm === part || rhythm === 'steady';

const creatures =
  (rhythm: Rhythm) =>
  ({ action, time }: StageMoment): StageMark[] =>
    PARTS.flatMap(({ part, column }, group) =>
      SLOTS.flatMap((slot, index) => {
        const shown = clamp((action * 1.35 - (group * 0.1 + index * 0.06)) / 0.14);
        if (shown <= 0) return [];
        const mark = wakes(rhythm, part)
          ? awake(part, index, column, slot, time)
          : creature(column + slot[0], slot[1], RESTING[part], 1);
        return [{ ...mark, alpha: mark.alpha * shown }];
      }),
    );

const fence = ({ from, to }: (typeof FENCES)[number]): ArtPixel[] => {
  const width = Math.round((to - from) / ART);
  const rails = FENCE.rails.flatMap((y) => Array.from({ length: width }, (_, x) => ({ x, y, colour: INKS.wood })));
  const posts = Array.from(
    { length: Math.floor((width - 2) / FENCE.posts) + 1 },
    (_, post) => post * FENCE.posts,
  ).flatMap((x) =>
    Array.from({ length: FENCE.bottom - FENCE.top + 1 }, (_, row) => [
      { x, y: FENCE.top + row, colour: INKS.wood },
      { x: x + 1, y: FENCE.top + row, colour: INKS.wood },
    ]).flat(),
  );
  return [...rails, ...posts];
};

const glade =
  (rhythm: Rhythm) =>
  ({ arrive }: StageMoment): StageMark[] => [
    ...FENCES.map(
      (span): StageMark => ({
        kind: 'pixels',
        x: span.from,
        y: ROAD_LEVEL,
        colour: INKS.wood,
        alpha: arrive * 0.85,
        pixels: fence(span),
      }),
    ),
    ...PARTS.map(
      ({ part, label, column }): StageMark => ({
        kind: 'text',
        text: label,
        size: 'label',
        align: 'center',
        x: column * ART,
        y: LABEL_Y,
        colour: INK,
        alpha: arrive * (wakes(rhythm, part) ? 1 : DIM_LABEL),
      }),
    ),
  ];

export const meadowStage = (rhythm: Rhythm): FrameStage => ({
  label: `A meadow of morning, afternoon and evening; ${AWAKE[rhythm]}`,
  side: 'left',
  road: ROAD_LEVEL,
  backdrop: 'forest',
  key: {
    y: 8,
    lines: [
      rhythm === 'steady' || rhythm === 'new' ? 'All day, you stay active' : 'Awake = your most active time of day',
    ],
  },
  scenery: glade(rhythm),
  marks: creatures(rhythm),
});
