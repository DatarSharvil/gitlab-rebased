import { campfirePixels } from '../campfire';
import { INK, type Rgb, STONE, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import {
  ART,
  type ArtPixel,
  type FrameStage,
  type GridPoint,
  type StageMark,
  type StageMoment,
  smooth,
} from '../stage';
import type { StoryFigures } from '../storyFigures';
import type { World } from '../world';
import { longDate } from './startFrame';

const GATE = { x: -5, width: 10, height: 9, lintel: 2, post: 2, course: 3, below: 14 } as const;
const SMOKE = { puffs: 4, from: -13, rise: 10, sway: 1.5, pace: 0.35, alpha: 0.5 } as const;
const FIRE = { below: 3, road: -9 } as const;
const LABEL_Y = ROAD_LEVEL - 4.4;
const TITLE_Y = ROAD_LEVEL - 3.4;
export const TITLE_CHARS = 40;

const lintelStone = (column: number, row: number, top: number): Rgb => {
  const keystone = column === GATE.width / 2 - 1 || column === GATE.width / 2;
  if (row === top || keystone) return STONE.cap;
  return column === 2 || column === GATE.width - 3 ? STONE.shade : STONE.face;
};

const postStone = (column: number, row: number): Rgb => {
  const lit = column % GATE.post === 0;
  if (row < 0 && -row % GATE.course === 0) return STONE.shade;
  if (!lit) return STONE.face;
  return Math.floor(-row / GATE.course) % 2 ? STONE.face : STONE.cap;
};

export const gatePixels = (): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  const top = -(GATE.height - 1);
  for (let row = top; row <= 0; row++) {
    for (let column = 0; column < GATE.width; column++) {
      const lintel = row < top + GATE.lintel;
      const post = column < GATE.post || column >= GATE.width - GATE.post;
      const colour = lintel ? lintelStone(column, row, top) : post ? postStone(column, row) : null;
      if (colour) pixels.push({ x: GATE.x + column, y: row, colour });
    }
  }
  for (const column of [GATE.width / 2 - 1, GATE.width / 2]) {
    pixels.push({ x: GATE.x + column, y: top + GATE.lintel, colour: STONE.face });
  }
  for (const column of [-1, GATE.width]) pixels.push({ x: GATE.x + column, y: top, colour: STONE.shade });
  return pixels;
};

export const smokePixels = (time: number): ArtPixel[] =>
  Array.from({ length: SMOKE.puffs }, (_, puff) => {
    const rise = (time * SMOKE.pace + puff / SMOKE.puffs) % 1;
    return {
      x: Math.round(Math.sin(rise * 5 + puff) * SMOKE.sway + rise * 2),
      y: Math.round(SMOKE.from - rise * SMOKE.rise),
      colour: puff % 2 ? STONE.face : STONE.cap,
      alpha: SMOKE.alpha * (1 - rise),
    };
  });

export const shortTitle = (title: string): string => {
  if (title.length <= TITLE_CHARS) return title;
  const cut = title.slice(0, TITLE_CHARS - 1);
  const word = cut.lastIndexOf(' ');
  return `${(word > TITLE_CHARS / 2 ? cut.slice(0, word) : cut).trimEnd()}…`;
};

const caption = (text: string, y: number, colour: Rgb, alpha: number): StageMark => ({
  kind: 'text',
  x: 0,
  y,
  text,
  size: 'label',
  align: 'center',
  colour,
  alpha,
});

const GLOW = { reach: 19, rise: 5 } as const;

const flicker = (time: number): number =>
  time ? 0.82 + 0.13 * Math.sin(time * 5.3) + 0.05 * Math.sin(time * 13.7) : 0.85;

const fire = (x: number, time: number, alpha: number): StageMark[] => {
  const y = ROAD_LEVEL + FIRE.below * ART;
  return [
    {
      kind: 'glow',
      x,
      y: y - GLOW.rise * ART,
      reach: GLOW.reach,
      colour: TANUKI_ORANGE,
      alpha: alpha * flicker(time),
    },
    {
      kind: 'pixels',
      x,
      y,
      colour: TANUKI_ORANGE,
      alpha,
      pixels: campfirePixels(time, time === 0),
    },
    { kind: 'pixels', x, y, colour: STONE.face, alpha, pixels: smokePixels(time) },
  ];
};

const labels = (title: string | null, alpha: number): StageMark[] => [
  caption('First merge request', LABEL_Y, TANUKI_ORANGE, alpha),
  ...(title ? [caption(shortTitle(title), TITLE_Y, INK, alpha)] : []),
];

export const campfireOf = ({ rooms, spineX }: World): GridPoint | undefined => {
  const start = rooms.find((room) => room !== undefined);
  return start && { x: spineX(start.row), y: start.row };
};

export const startStage = ({
  firstMergedOn,
  firstMergedTitle,
}: Pick<StoryFigures, 'firstMergedOn' | 'firstMergedTitle'>): FrameStage => ({
  label: firstMergedOn
    ? `A stone gate on the road with a campfire beside it: your first merge request, on ${longDate(firstMergedOn)}`
    : 'A stone gate on the road with a campfire beside it',
  side: 'right',
  road: ROAD_LEVEL,
  ground: 'meadow',
  scenery: ({ arrive, spine = FIRE.road }: StageMoment) => [
    {
      kind: 'pixels',
      x: spine,
      y: ROAD_LEVEL + GATE.below * ART,
      colour: STONE.face,
      alpha: smooth(arrive),
      pixels: gatePixels(),
    },
  ],
  marks: ({ arrive, action, time, spine = FIRE.road }: StageMoment) => [
    ...fire(spine, time, smooth(arrive)),
    ...(firstMergedOn ? labels(firstMergedTitle, smooth(action)) : []),
  ],
});
