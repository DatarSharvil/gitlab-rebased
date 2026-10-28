import { BG, INK, mix, PINK, PURPLE, type Rgb, SOFT_INK } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, CELL, clamp, type FrameStage, type StageMark, type StageMoment, smoother } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

type Hearts = Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators'>;

const LAVENDER: Rgb = mix(PURPLE, SOFT_INK, 0.6);
const DEEP_PINK: Rgb = mix(PINK, BG, 0.12);

const MOST_PEOPLE = 24;
const CLOSEST = 3;
const SLOT = { columns: 8, rows: 3, apart: 7.4, stagger: 3.4, rise: 11, feet: 8, jitter: 1.2 } as const;
const TIERS = [
  { from: 0.6, size: 1.95, colour: PINK },
  { from: 0.3, size: 1.5, colour: DEEP_PINK },
  { from: 0.12, size: 1.15, colour: DEEP_PINK },
  { from: 0, size: 0.88, colour: DEEP_PINK },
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
const KEY_Y = 8;

const SLOTS = Array.from({ length: SLOT.rows * SLOT.columns }, (_, index) => {
  const [row, column] = [Math.floor(index / SLOT.columns), index % SLOT.columns];
  return {
    x: (column - (SLOT.columns - 1) / 2) * SLOT.apart + (row === 1 ? SLOT.stagger : 0),
    y: -SLOT.feet - row * SLOT.rise + (((column * 5 + row * 3) % 3) - 1) * SLOT.jitter,
  };
}).sort((a, b) => Math.hypot(a.x / 1.25, a.y + SLOT.feet) - Math.hypot(b.x / 1.25, b.y + SLOT.feet));

const personPixels = (colour: Rgb): ArtPixel[] => PERSON.map(([x, y]) => ({ x: x - 1, y: y - PERSON_HEIGHT, colour }));

const tierOf = (closeness: number) => TIERS.find(({ from }) => closeness >= from) ?? TIERS[TIERS.length - 1];

const closenessOf = ({ uniqueCollaborators, topCollaborators }: Hearts): number[] => {
  const exchanges = topCollaborators.map((person) => person.exchanges).sort((a, b) => b - a);
  const most = Math.max(1, exchanges[0] ?? 1);
  return Array.from(
    { length: Math.min(MOST_PEOPLE, uniqueCollaborators) },
    (_, index) => (exchanges[index] ?? 0) / most,
  );
};

const teammates =
  (closeness: readonly number[]) =>
  ({ arrive, action, time }: StageMoment): StageMark[] =>
    closeness.flatMap((close, index): StageMark[] => {
      const slot = SLOTS[index] ?? SLOTS[0];
      const x = slot.x * ART;
      const feet = ROAD_LEVEL + slot.y * ART;
      const shown = clamp((arrive * 1.3 - index * 0.02) / 0.3);
      const pop = smoother((action * 1.3 - index * 0.02) / 0.3);
      const tier = tierOf(close);
      const height = (4 * tier.size * CELL) / 5;
      const person: StageMark = {
        kind: 'pixels',
        x: x - ART / 2,
        y: feet,
        colour: LAVENDER,
        alpha: shown,
        pixels: personPixels(index < CLOSEST ? INK : LAVENDER),
      };
      const heart: StageMark = {
        kind: 'heart',
        x,
        y:
          feet -
          (PERSON_HEIGHT + HEART_GAP) * ART -
          height / 2 +
          BOB.size * Math.sin(BOB.rate * time + index * BOB.phase),
        size: tier.size * pop,
        colour: tier.colour,
        alpha: pop,
      };
      return [person, heart];
    });

export const heartsStage = (figures: Hearts): FrameStage => {
  const { uniqueCollaborators } = figures;
  if (uniqueCollaborators <= 0) {
    return { label: 'An empty road, waiting for company', side: 'right', road: ROAD_LEVEL, backdrop: 'cells' };
  }
  return {
    label: `${counted(uniqueCollaborators, 'teammate')}, each with a heart above their head`,
    side: 'right',
    road: ROAD_LEVEL,
    backdrop: 'cells',
    key: {
      y: KEY_Y,
      lines: [
        uniqueCollaborators > MOST_PEOPLE ? `Your ${MOST_PEOPLE} closest teammates` : 'One person = one teammate',
        'Bigger heart = more of your reviews',
      ],
    },
    marks: teammates(closenessOf(figures)),
  };
};
