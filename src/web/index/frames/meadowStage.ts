import { CANDLE, INK, type Rgb, STONE } from '../palette';
import { ROAD_LEVEL } from '../road';
import {
  ART,
  type ArtPixel,
  clamp,
  type FrameStage,
  type StageFocus,
  type StageMark,
  type StageMoment,
} from '../stage';
import type { Rhythm } from './meadowFrame';
import { fencePixels, MEADOW_INKS, meadowGround } from './meadowGround';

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
  { part: 'morning', label: 'Morning', column: -20 },
  { part: 'afternoon', label: 'Afternoon', column: 0 },
  { part: 'evening', label: 'Evening', column: 20 },
] as const satisfies readonly { part: Part; label: string; column: number }[];

const SLOTS: Cells = [
  [-5, -37],
  [2, -44],
  [6, -34],
  [-6, -26],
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
  firefly: CANDLE,
  spark: [255, 226, 194],
  resting: [111, 105, 144],
  ember: STONE.shade,
} as const satisfies Record<string, Rgb>;

const LABEL_Y = ROAD_LEVEL - 2.3;
const ROOM_REACH = 9.2;
const LIFT = 4;
const DIM_LABEL = 0.45;
const RESTING_ALPHA = 0.55;
const FLIGHT = { span: 12, seconds: 9, beat: 0.36, phases: [0, 0.35, 0.55, 0.1, 0.65] };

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

const firefly = (slot: number, column: number, [x, y]: readonly [number, number], time: number) => ({
  at: [column + x + Math.sin(time / 2.3 + slot * 2.1) * 1.6, y + Math.cos(time / 2.7 + slot * 1.4) * 1.3] as const,
  pulse: 0.5 + 0.5 * Math.sin(time / 0.85 + slot * 1.9),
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
  const { at, pulse } = firefly(slot, column, [x, y], time);
  return creature(
    at[0],
    at[1],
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

const shownAt = (action: number, group: number, index: number) =>
  clamp((action * 1.35 - (group * 0.1 + index * 0.06)) / 0.14);

const EVENING = 2;
const FIREFLY_GLOW = { reach: 7, alpha: 0.3 } as const;

const fireflyGlows = (rhythm: Rhythm, action: number, time: number): StageMark[] =>
  wakes(rhythm, 'evening')
    ? SLOTS.flatMap((slot, index): StageMark[] => {
        const shown = shownAt(action, EVENING, index);
        if (shown <= 0) return [];
        const { at, pulse } = firefly(index, PARTS[EVENING].column, slot, time);
        return [
          {
            kind: 'glow',
            x: cell(at[0]) + ART,
            y: ROAD_LEVEL + cell(at[1]) + ART,
            reach: FIREFLY_GLOW.reach,
            colour: INKS.firefly,
            alpha: shown * FIREFLY_GLOW.alpha * pulse,
          },
        ];
      })
    : [];

const creatures =
  (rhythm: Rhythm) =>
  ({ action, time }: StageMoment): StageMark[] => [
    ...PARTS.flatMap(({ part, column }, group) =>
      SLOTS.flatMap((slot, index) => {
        const shown = shownAt(action, group, index);
        if (shown <= 0) return [];
        const mark = wakes(rhythm, part)
          ? awake(part, index, column, slot, time)
          : creature(column + slot[0], slot[1], RESTING[part], 1);
        return [{ ...mark, alpha: mark.alpha * shown }];
      }),
    ),
    ...fireflyGlows(rhythm, action, time),
  ];

const LEAD_ART = { morning: { x: 5, y: 3 }, afternoon: { x: 5, y: 3 }, evening: { x: 1, y: 1 } } as const;

const leadOf = (rhythm: Rhythm): StageFocus => {
  const part = rhythm === 'morning' || rhythm === 'evening' ? rhythm : 'afternoon';
  const { column } = PARTS.find((at) => at.part === part) ?? PARTS[1];
  const [x, y] = SLOTS[0] ?? [0, 0];
  return { x: cell(part === 'morning' ? column : column + x), y: ROAD_LEVEL + cell(y), art: LEAD_ART[part] };
};

const keyLine = (rhythm: Rhythm) =>
  rhythm === 'steady' || rhythm === 'new' ? 'All day, you stay active' : 'Awake = your most active time of day';

const glade = (rhythm: Rhythm) => {
  const ground = meadowGround(rhythm);
  const fences = fencePixels(rhythm);
  return ({ arrive }: StageMoment): StageMark[] => [
    { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: INK, alpha: arrive, pixels: ground },
    { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: MEADOW_INKS[rhythm].wood, alpha: arrive, pixels: fences },
    ...PARTS.map(
      ({ part, label, column }): StageMark => ({
        kind: 'text',
        text: label,
        size: 'caption',
        align: 'center',
        x: column * ART,
        y: LABEL_Y,
        colour: INK,
        alpha: arrive * (wakes(rhythm, part) ? 1 : DIM_LABEL),
      }),
    ),
  ];
};

export const meadowStage = (rhythm: Rhythm): FrameStage => ({
  label: `A meadow of morning, afternoon and evening; ${AWAKE[rhythm]}`,
  road: ROAD_LEVEL - LIFT,
  reach: ROOM_REACH,
  ground: 'meadow',
  key: { lines: [keyLine(rhythm)] },
  scenery: glade(rhythm),
  marks: creatures(rhythm),
  focus: () => leadOf(rhythm),
});
