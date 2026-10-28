import { ORANGE, PINK, type Rgb, SOFT_INK, WHITE } from '../palette';
import {
  CELL,
  type CellTarget,
  type FrameStage,
  type KeyLine,
  type StageCells,
  type StageMark,
  type StageMoment,
  smoother,
} from '../stage';
import { hash2, placeAll } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

const LAV: Rgb = [169, 155, 240];
const NAME_INK: Rgb = [220, 216, 232];
const BRIGHT_INK: Rgb = [247, 247, 245];

const ORBITS = [
  { radius: 4.6, speed: 0.26, scale: 1.1 },
  { radius: 8, speed: 0.11, scale: 0.85 },
  { radius: 11.2, speed: 0.065, scale: 0.66 },
] as const;
const PER_ORBIT = 3;
const HEARTS = [0.95, 0.75, 0.6] as const;
const MOST_PEOPLE = ORBITS.length * PER_ORBIT;
const KEY_Y = 12.4;
const FIRE = { x: 2.2, y: 0.1, size: 1.7, rate: 6 } as const;
const FIGURE_RISE = 0.7;

type People = StoryFigures['topCollaborators'];

const gathered = (count: number): CellTarget[] =>
  Array.from({ length: count }, (_, index) => ({
    x: 0,
    y: 0,
    scale: index === 0 ? 1.45 : 0.4,
    alpha: index === 0 ? 1 : 0,
    colour: [...WHITE],
  }));

const orbitOf = (index: number, time: number) => {
  const ring = Math.floor(index / PER_ORBIT);
  const orbit = ORBITS[ring] ?? ORBITS[ORBITS.length - 1];
  const angle = (index % PER_ORBIT) * ((2 * Math.PI) / PER_ORBIT) + ring * 1.1 + 0.5 + time * orbit.speed;
  return { ring, orbit, x: Math.cos(angle) * orbit.radius, y: Math.sin(angle) * orbit.radius };
};

const ringMarks = (arrive: number, time: number): StageMark[] => {
  const alpha = 0.3 * smoother((arrive - 0.15) / 0.5);
  if (alpha < 0.01) return [];
  return ORBITS.map(({ radius, speed }) => ({
    kind: 'ring',
    x: 0,
    y: 0,
    radius,
    turn: time * speed * 0.15,
    colour: SOFT_INK,
    alpha,
  }));
};

const peopleMarks =
  (people: People) =>
  ({ arrive, time, hovered }: StageMoment): StageMark[] => {
    const placed = people.slice(0, MOST_PEOPLE).map((person, index) => {
      const { ring, orbit, x, y } = orbitOf(index, time);
      const e = smoother((arrive - hash2(index, 5) * 0.3) / 0.7);
      const size = 1.1 * orbit.scale * (index === hovered ? 1.3 : 1);
      return { person, x: x * e, y: y * e, size, alpha: (0.95 - ring * 0.12) * e };
    });
    const discs: StageMark[] = placed.map(({ x, y, size, alpha }, index) => ({
      kind: 'sprite',
      sprite: 'person',
      x,
      y,
      size,
      colour: LAV,
      alpha,
      ...(arrive > 0.7 ? { hover: index } : {}),
    }));
    const rings = placed.length ? ringMarks(arrive, time) : [];
    const hearts: StageMark[] = placed.map(({ x, y, size }, index) => {
      const ring = Math.floor(index / PER_ORBIT);
      const pop = smoother((arrive - 0.55 - (index % PER_ORBIT) * 0.04 - ring * 0.06) / 0.25);
      return {
        kind: 'heart',
        x,
        y: y - size * CELL * FIGURE_RISE - 0.6 + 0.1 * Math.sin(1.6 * time + index),
        size: (HEARTS[ring] ?? HEARTS[HEARTS.length - 1]) * pop,
        colour: PINK,
        alpha: pop,
      };
    });
    if (arrive <= 0.5) return [...rings, ...discs];
    const shown = smoother((arrive - 0.5) / 0.3);
    const names: StageMark[] = placed.map(({ person, x, y, size }, index) => {
      const lit = index === hovered;
      return {
        kind: 'text',
        text: person.username,
        x,
        y,
        size: 'label',
        beside: { size, ...(lit ? { suffix: `  ${counted(person.exchanges, 'exchange')}` } : {}) },
        colour: lit ? BRIGHT_INK : NAME_INK,
        alpha: lit ? shown : 0.8 * shown,
        ...(lit ? { weight: 500 } : {}),
      };
    });
    const you: StageMark = {
      kind: 'text',
      text: 'you',
      x: 0,
      y: 2.1 * CELL,
      size: 'label',
      align: 'center',
      colour: BRIGHT_INK,
      alpha: 0.85 * shown,
    };
    return [...rings, ...discs, ...hearts, ...names, you];
  };

const GATHERED: KeyLine = { text: 'your squares gather into one: you', swatch: { colour: WHITE, shape: 'square' } };

const keyOf = (people: People): KeyLine[] =>
  people.length
    ? [
        GATHERED,
        { text: 'each figure is someone you built with most', swatch: { colour: LAV, shape: 'person' } },
        { text: 'the closer the orbit, the more you traded, the bigger the heart' },
      ]
    : [GATHERED];

const campfire = ({ arrive, time }: StageMoment): StageMark[] => [
  {
    kind: 'sprite',
    sprite: Math.floor(time * FIRE.rate) % 2 ? 'flicker' : 'fire',
    x: FIRE.x,
    y: FIRE.y,
    size: FIRE.size,
    colour: ORANGE,
    alpha: smoother(arrive / 0.5),
  },
];

const describe = (people: People): string => {
  const shown = Math.min(people.length, MOST_PEOPLE);
  if (!shown) return 'Your work gathered into one block, with no one named from public work around it';
  const circled = `Your work gathered into one block, circled by the ${counted(shown, 'person', 'people')} you traded with most`;
  return shown > 1 ? `${circled}, the closest on the inner orbit` : circled;
};

export const togetherStage = (cells: StageCells, people: People): FrameStage => ({
  label: describe(people),
  side: 'left',
  backdrop: 'stars',
  cells,
  place: placeAll(gathered(cells.count)),
  lead: 0,
  key: { y: KEY_Y, lines: keyOf(people) },
  scenery: campfire,
  marks: peopleMarks(people),
});
