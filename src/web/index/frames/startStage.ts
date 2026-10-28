import { campfirePixels } from '../campfire';
import { INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { type ArtPixel, type FrameStage, type StageMark, type StageMoment, smooth } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { longDate } from './startFrame';

const STONE: Rgb = [124, 117, 155];
const GATE = { x: -14, width: 10, height: 9, lintel: 2, post: 2 } as const;
const FIRE_X = 2.4;
const LABEL_Y = ROAD_LEVEL - 4.4;
const TITLE_Y = ROAD_LEVEL - 3.4;
export const TITLE_CHARS = 40;

export const gatePixels = (): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  const top = -(GATE.height - 1);
  for (let row = top; row <= 0; row++) {
    for (let column = 0; column < GATE.width; column++) {
      const lintel = row < top + GATE.lintel;
      const post = column < GATE.post || column >= GATE.width - GATE.post;
      if (lintel || post) pixels.push({ x: GATE.x + column, y: row, colour: STONE });
    }
  }
  return pixels;
};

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

const labels = (title: string | null, alpha: number): StageMark[] => [
  caption('First merge request', LABEL_Y, TANUKI_ORANGE, alpha),
  ...(title ? [caption(shortTitle(title), TITLE_Y, INK, alpha)] : []),
];

export const startStage = ({
  firstMergedOn,
  firstMergedTitle,
}: Pick<StoryFigures, 'firstMergedOn' | 'firstMergedTitle'>): FrameStage => ({
  label: firstMergedOn
    ? `A stone gate on the road with a campfire beside it: your first merge request, on ${longDate(firstMergedOn)}`
    : 'A stone gate on an empty road',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'forest',
  scenery: ({ arrive }: StageMoment) => [
    { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: STONE, alpha: smooth(arrive), pixels: gatePixels() },
  ],
  marks: ({ arrive, action, time }: StageMoment) =>
    firstMergedOn
      ? [
          {
            kind: 'pixels',
            x: FIRE_X,
            y: ROAD_LEVEL,
            colour: TANUKI_ORANGE,
            alpha: smooth(arrive),
            pixels: campfirePixels(time, time === 0),
          },
          ...labels(firstMergedTitle, smooth(action)),
        ]
      : [],
});
