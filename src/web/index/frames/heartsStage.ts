import { BG, INK, type Rgb, TANUKI_PINK } from '../palette';
import { ROAD_LEVEL } from '../road';
import {
  ART,
  type ArtPixel,
  CELL,
  checked,
  clamp,
  type FrameStage,
  type Layout,
  type StageMark,
  type StageMoment,
} from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

type Hearts = Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators'>;

const SHADES = {
  teammate: [183, 170, 230],
  closest: [255, 95, 168],
  count: [255, 154, 203],
} as const satisfies Record<string, Rgb>;

const MOST_PEOPLE = 24;
const ROOM_REACH = 9;
const CLOSEST = 3;
const SLOT = { columns: 8, rows: 3, apart: 7.4, stagger: 3.4, rise: 11, feet: 8, jitter: 1.2 } as const;
const TIERS = [
  { from: 0.6, size: 1.95, colour: SHADES.closest },
  { from: 0.3, size: 1.5, colour: TANUKI_PINK },
  { from: 0.12, size: 1.15, colour: TANUKI_PINK },
  { from: 0, size: 0.88, colour: TANUKI_PINK },
] as const;
const PERSON = [
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [1, 2],
  [0, 3],
  [2, 3],
] as const;
const PERSON_HEIGHT = 4;
const HEART_GAP = 2.2;
const BOB = { size: 0.11, rate: 1.5, phase: 0.9 } as const;
const POP = { lead: 0.3, settle: 0.25 } as const;
const COUNT_BELOW = 1.1;
const CLEARING = { above: 14, pad: 8, least: 15, floor: -3, widest: 44, rim: 4, rimAlpha: 0.6, alpha: 0.82 } as const;

const CROWD = {
  wide: { ...SLOT, shift: 0, grow: 1 },
  narrow: { ...SLOT, apart: 12.3, stagger: 6.2, rise: 13.5, shift: -3.9, grow: 1.3 },
} as const satisfies Record<Layout, typeof SLOT & { shift: number; grow: number }>;

const slotsOf = (layout: Layout) => {
  const { columns, rows, apart, stagger, rise, feet, jitter, shift } = CROWD[layout];
  return Array.from({ length: rows * columns }, (_, index) => {
    const [row, column] = [Math.floor(index / columns), index % columns];
    return {
      x: shift + (column - (columns - 1) / 2) * apart + (row === 1 ? stagger : 0),
      y: -feet - row * rise + (((column * 5 + row * 3) % 3) - 1) * jitter,
    };
  }).sort((a, b) => Math.hypot((a.x - shift) / 1.25, a.y + feet) - Math.hypot((b.x - shift) / 1.25, b.y + feet));
};

const SLOTS = { wide: slotsOf('wide'), narrow: slotsOf('narrow') } as const;

const personPixels = (colour: Rgb): ArtPixel[] => PERSON.map(([x, y]) => ({ x: x - 1, y: y - PERSON_HEIGHT, colour }));

const tierOf = (closeness: number) => TIERS.find(({ from }) => closeness >= from) ?? TIERS[TIERS.length - 1];

const popOf = (shown: number): number => {
  const pop = clamp((shown - POP.lead) / (1 - POP.lead));
  return pop < 1 ? 1 - (1 - pop) ** 3 * (1 + POP.settle * Math.sin(pop * Math.PI)) : 1;
};

const span = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, Math.floor(to) - Math.ceil(from) + 1) }, (_, step) => Math.ceil(from) + step);

const clearingPixels = (people: number): ArtPixel[] => {
  const crowd = SLOTS.wide.slice(0, people);
  const [left, right] = [Math.min(...crowd.map(({ x }) => x)), Math.max(...crowd.map(({ x }) => x))];
  const [top, bottom] = [Math.min(...crowd.map(({ y }) => y)) - CLEARING.above, Math.max(...crowd.map(({ y }) => y))];
  const across = Math.max(CLEARING.least, (right - left) / 2 + CLEARING.pad);
  const down = Math.max(CLEARING.least, (bottom - top) / 2 + CLEARING.pad);
  const [middle, centre] = [(left + right) / 2, (top + bottom) / 2];
  const edge = 1 - CLEARING.rim / Math.min(across, down);
  return span(centre - down, Math.min(centre + down, CLEARING.floor)).flatMap((y) =>
    span(Math.max(middle - across, -CLEARING.widest), Math.min(middle + across, CLEARING.widest)).flatMap((x) => {
      const reach = ((x - middle) / across) ** 2 + ((y - centre) / down) ** 2;
      if (reach > 1 || (reach > edge && !checked(x, y))) return [];
      return [{ x, y, colour: BG, alpha: reach > edge ? CLEARING.rimAlpha : 1 }];
    }),
  );
};

const clearing =
  (pixels: readonly ArtPixel[]) =>
  ({ arrive }: StageMoment): StageMark[] => [
    { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: BG, alpha: CLEARING.alpha * arrive, pixels },
  ];

const closenessOf = ({ uniqueCollaborators, topCollaborators }: Hearts) => {
  const exchanges = topCollaborators.map((person) => person.exchanges).sort((a, b) => b - a);
  const most = Math.max(1, exchanges[0] ?? 1);
  return Array.from({ length: Math.min(MOST_PEOPLE, uniqueCollaborators) }, (_, index) => ({
    close: (exchanges[index] ?? 0) / most,
    exchanges: exchanges[index] ?? 0,
  }));
};

const exchangeCount = (exchanges: number, x: number, below: number, alpha: number): StageMark[] =>
  exchanges > 0
    ? [
        {
          kind: 'text',
          text: counted(exchanges, 'exchange'),
          size: 'caption',
          align: 'center',
          x,
          y: below + COUNT_BELOW,
          colour: SHADES.count,
          alpha,
        },
      ]
    : [];

const teammates =
  (crowd: readonly { close: number; exchanges: number }[], layout: Layout) =>
  ({ arrive, action, time }: StageMoment): StageMark[] => {
    const slots = SLOTS[layout];
    const { grow } = CROWD[layout];
    const below = ROAD_LEVEL + Math.max(...slots.slice(0, crowd.length).map(({ y }) => y)) * ART;
    return crowd.flatMap(({ close, exchanges }, index): StageMark[] => {
      const slot = slots[index] ?? slots[0];
      const x = slot.x * ART;
      const feet = ROAD_LEVEL + slot.y * ART;
      const shown = clamp((arrive * 1.3 - index * 0.02) / 0.3);
      const landed = clamp((action * 1.3 - index * 0.02) / 0.3);
      const pop = popOf(landed);
      const tier = tierOf(close);
      const size = tier.size * grow;
      const height = (4 * size * CELL) / 5;
      const person: StageMark = {
        kind: 'pixels',
        x: x - ART / 2,
        y: feet,
        colour: SHADES.teammate,
        alpha: shown,
        pixels: personPixels(index < CLOSEST ? INK : SHADES.teammate),
      };
      const heart: StageMark = {
        kind: 'heart',
        x,
        y:
          feet -
          (PERSON_HEIGHT + HEART_GAP) * ART -
          (height * pop) / 2 +
          BOB.size * Math.sin(BOB.rate * time + index * BOB.phase),
        size: size * pop,
        colour: tier.colour,
        alpha: pop > 0 ? clamp(landed * 1.4) : 0,
      };
      return [person, heart, ...(index === 0 ? exchangeCount(exchanges, x, below, clamp((landed - 0.85) / 0.15)) : [])];
    });
  };

export const heartsStage = (figures: Hearts): FrameStage => {
  const { uniqueCollaborators } = figures;
  const base = { road: ROAD_LEVEL, reach: ROOM_REACH, ground: 'meadow' as const };
  if (uniqueCollaborators <= 0) return { ...base, label: 'An empty road, waiting for company' };
  return {
    ...base,
    label: `${counted(uniqueCollaborators, 'teammate')}, each with a heart above their head`,
    key: {
      lines: [
        uniqueCollaborators > MOST_PEOPLE ? `Your ${MOST_PEOPLE} closest teammates` : 'One person = one teammate',
        'Bigger heart = more of your reviews',
      ],
    },
    scenery: clearing(clearingPixels(Math.min(MOST_PEOPLE, uniqueCollaborators))),
    marks: teammates(closenessOf(figures), 'wide'),
    narrow: { marks: teammates(closenessOf(figures), 'narrow') },
  };
};
