import { type Rgb, SOFT_INK, WHITE } from '../palette';
import {
  type CellTarget,
  type FrameStage,
  type KeyLine,
  type StageCells,
  type StageMark,
  type StageMoment,
  type StageView,
  smoother,
} from '../stage';
import { hash2, placeAll } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';

export const LAV: Rgb = [169, 155, 240];
const NAME_INK: Rgb = [220, 216, 232];
const BRIGHT_INK: Rgb = [247, 247, 245];

const ORBITS = [
  { radius: 4.6, speed: 0.26, scale: 1.1 },
  { radius: 8, speed: 0.11, scale: 0.85 },
  { radius: 11.2, speed: 0.065, scale: 0.66 },
] as const;
const PER_ORBIT = 3;
const MOST_PEOPLE = ORBITS.length * PER_ORBIT;
const CELL = 0.82;
const MONO_WIDTH = 0.6;
const FALLBACK_VIEW: StageView = { unit: 26, left: -16, right: 16 };
const KEY_Y = 12.4;
const SHORTEST_NAME = 4;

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

const ringDots = ({ view, arrive, time }: StageMoment & { view: StageView }): StageMark[] => {
  const alpha = 0.3 * smoother((arrive - 0.15) / 0.5);
  if (alpha < 0.01) return [];
  const size = 2 / (view.unit * CELL);
  return ORBITS.flatMap(({ radius, speed }) => {
    const dots = Math.max(24, Math.round((2 * Math.PI * radius * view.unit) / 12));
    return Array.from({ length: dots }, (_, dot) => {
      const angle = (dot / dots) * 2 * Math.PI + time * speed * 0.15;
      return {
        kind: 'square' as const,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        size,
        colour: SOFT_INK,
        alpha,
      };
    });
  });
};

const fitted = (name: string, suffix: string, chars: number): string => {
  if (name.length + suffix.length <= chars) return name + suffix;
  const room = chars - suffix.length;
  if (room >= 4) return `${name.slice(0, room - 1)}…${suffix}`;
  if (suffix) return fitted(name, '', chars);
  return `${name.slice(0, Math.max(2, chars - 1))}…`;
};

const nameLabel = (
  name: string,
  suffix: string,
  at: { x: number; y: number; gap: number; char: number },
  view: StageView,
) => {
  const room = { right: view.right - (at.x + at.gap), left: at.x - at.gap - view.left };
  const outward = at.x >= 0 ? 'right' : 'left';
  const side = room[outward] >= SHORTEST_NAME * at.char ? outward : outward === 'right' ? 'left' : 'right';
  return {
    x: side === 'right' ? at.x + at.gap : at.x - at.gap,
    align: side === 'right' ? ('left' as const) : ('right' as const),
    text: fitted(name, suffix, Math.floor(room[side] / at.char)),
  };
};

const peopleMarks =
  (people: People) =>
  (moment: StageMoment): StageMark[] => {
    const view = moment.view ?? FALLBACK_VIEW;
    const { arrive, time, mobile } = moment;
    const px = mobile ? 9 : 11;
    const placed = people.slice(0, MOST_PEOPLE).map((person, index) => {
      const { ring, orbit, x, y } = orbitOf(index, time);
      const e = smoother((arrive - hash2(index, 5) * 0.3) / 0.7);
      return { person, x: x * e, y: y * e, size: 1.1 * orbit.scale, alpha: (0.95 - ring * 0.12) * e };
    });
    const pointer = arrive > 0.7 ? view.pointer : undefined;
    let hovered = -1;
    if (pointer) {
      let nearest = Number.POSITIVE_INFINITY;
      placed.forEach(({ x, y, size }, index) => {
        const reach = Math.max(16, (size * CELL * view.unit) / 2 + 8);
        const distance = Math.hypot(pointer.x - x, pointer.y - y) * view.unit;
        if (distance < reach && distance < nearest) {
          nearest = distance;
          hovered = index;
        }
      });
    }
    const discs: StageMark[] = placed.map(({ x, y, size, alpha }, index) => ({
      kind: 'circle',
      x,
      y,
      size: index === hovered ? size * 1.3 : size,
      colour: LAV,
      alpha,
    }));
    const rings = placed.length ? ringDots({ ...moment, view }) : [];
    if (arrive <= 0.5) return [...rings, ...discs];
    const shown = smoother((arrive - 0.5) / 0.3);
    const names: StageMark[] = placed.map(({ person, x, y, size }, index) => {
      const lit = index === hovered;
      const gap = ((lit ? size * 1.3 : size) * CELL) / 2 + 7 / view.unit;
      const suffix = lit ? `  ${counted(person.exchanges, 'exchange')}` : '';
      const label = nameLabel(person.username, suffix, { x, y, gap, char: (px * MONO_WIDTH) / view.unit }, view);
      return {
        kind: 'text',
        ...label,
        y: y + 4 / view.unit,
        px,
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
      px,
      align: 'center',
      colour: BRIGHT_INK,
      alpha: 0.85 * shown,
    };
    return [...rings, ...discs, ...names, you];
  };

const GATHERED: KeyLine = { text: 'your squares gather into one: you', swatch: { colour: WHITE, shape: 'square' } };

const keyOf = (people: People): KeyLine[] =>
  people.length
    ? [
        GATHERED,
        { text: 'each circle is someone you built with most', swatch: { colour: LAV, shape: 'circle' } },
        { text: 'the closer the orbit, the more you traded' },
      ]
    : [GATHERED];

const describe = (people: People): string => {
  const shown = Math.min(people.length, MOST_PEOPLE);
  if (!shown) return 'Your work gathered into one block, with no one named from public work around it';
  const circled = `Your work gathered into one block, circled by the ${counted(shown, 'person', 'people')} you traded with most`;
  return shown > 1 ? `${circled}, the closest on the inner orbit` : circled;
};

export const togetherStage = (cells: StageCells, people: People): FrameStage => ({
  label: describe(people),
  side: 'left',
  cells,
  place: placeAll(gathered(cells.count)),
  lead: 0,
  key: { y: KEY_Y, lines: keyOf(people) },
  marks: peopleMarks(people),
});
