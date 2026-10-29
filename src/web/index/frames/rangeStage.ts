import { BG, CANDLE, INK, LAVENDER, type Rgb, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, clamp, type FrameStage, type GridPoint, type StageMark, type StageMoment } from '../stage';
import type { ProjectMerges, StoryFigures } from '../storyFigures';
import { campName } from './campFrame';
import { counted } from './frameCopy';

const SKY = [
  [0, -46],
  [-22, -32],
  [21, -34],
  [-9, -58],
  [13, -60],
  [-28, -52],
  [27, -52],
  [-5, -30],
  [29, -14],
  [-29, -20],
  [8, -18],
  [-17, -17],
  [-38, -38],
  [37, -38],
  [-17, -72],
  [19, -76],
  [2, -80],
  [-39, -66],
  [39, -68],
  [-36, -10],
] as const;

const LINES = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [1, 5],
  [1, 7],
  [1, 9],
  [2, 6],
  [2, 8],
  [2, 10],
  [3, 5],
  [4, 6],
  [7, 11],
  [7, 10],
  [5, 12],
  [6, 13],
  [3, 14],
  [4, 15],
  [14, 16],
  [5, 17],
  [6, 18],
  [9, 19],
] as const;

export const MOST_STARS = SKY.length;

const INKS = {
  line: LAVENDER,
  bright: [201, 188, 242],
  faint: [143, 115, 224],
  core: [255, 240, 230],
  glint: CANDLE,
} as const satisfies Record<string, Rgb>;

const ARMS = { biggest: 5, many: 4, some: 3, few: 2 } as const;
const DOT = { size: 0.13, every: 0.32 } as const;
const FAINT = { line: 0.55, drop: 0.6 } as const;
const CLEARING = { wide: 42, tall: 31, above: 36, rim: 1.12, alpha: 0.9 } as const;
const LONGEST = { biggest: 18, other: 14 } as const;
const DIM_LABEL = 0.7;
const LABELLED = 3;

const starAt = (index: number): GridPoint => {
  const [x, y] = SKY[index] ?? [0, 0];
  return { x: x * ART, y: ROAD_LEVEL + y * 0.8 * ART };
};

const shortened = (name: string, longest: number) => (name.length > longest ? `${name.slice(0, longest - 1)}…` : name);

const armOf = (merged: number, index: number) =>
  index === 0 ? ARMS.biggest : merged >= 10 ? ARMS.many : merged >= 3 ? ARMS.some : ARMS.few;

const cross = (arm: number, colour: Rgb, core: Rgb, glint: Rgb = colour): ArtPixel[] => [
  ...Array.from({ length: arm }, (_, step) => step + 1).flatMap((step) => {
    const shade = step === 1 ? glint : colour;
    return [
      { x: -step, y: 0, colour: shade },
      { x: step, y: 0, colour: shade },
      { x: 0, y: -step, colour: shade },
      { x: 0, y: step, colour: shade },
    ];
  }),
  { x: 0, y: 0, colour: core },
];

const clearingPixels = (): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  const [rx, ry] = [CLEARING.wide, CLEARING.tall];
  for (let y = -Math.ceil(ry * CLEARING.rim); y <= Math.ceil(ry * CLEARING.rim); y++) {
    for (let x = -Math.ceil(rx * CLEARING.rim); x <= Math.ceil(rx * CLEARING.rim); x++) {
      const e = (x / rx) ** 2 + (y / ry) ** 2;
      if (e <= 1 || (e <= CLEARING.rim && ((x + y) & 1) === 0)) pixels.push({ x, y, colour: BG });
    }
  }
  return pixels;
};

const CLEARING_PIXELS = clearingPixels();

const nightClearing = ({ arrive }: StageMoment): StageMark[] => [
  {
    kind: 'pixels',
    x: 0,
    y: ROAD_LEVEL - CLEARING.above * ART,
    colour: BG,
    alpha: arrive * CLEARING.alpha,
    pixels: CLEARING_PIXELS,
  },
];

const dotted = (from: GridPoint, to: GridPoint, colour: Rgb, alpha: number): StageMark[] => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const dots = Math.max(1, Math.floor(length / DOT.every));
  return Array.from({ length: dots + 1 }, (_, dot) => dot / dots).map((t) => ({
    kind: 'square',
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    size: DOT.size,
    colour,
    alpha,
  }));
};

const shownAt = (action: number, index: number) => clamp((action * 1.3 - index * 0.06) / 0.14);

const labels = (stars: readonly ProjectMerges[], arrive: number): StageMark[] => {
  const [biggest, ...rest] = stars;
  if (!biggest) return [];
  const at = starAt(0);
  const x = at.x + (ARMS.biggest + 2.5) * ART;
  return [
    {
      kind: 'text',
      text: shortened(campName(biggest.name), LONGEST.biggest),
      size: 'label',
      x,
      y: at.y + 0.1,
      colour: TANUKI_ORANGE,
      alpha: arrive,
    },
    {
      kind: 'text',
      text: counted(biggest.merged, 'change'),
      size: 'label',
      x,
      y: at.y + 0.85,
      colour: INK,
      alpha: arrive,
    },
    ...rest.slice(0, LABELLED - 1).flatMap(({ name, merged }, index): StageMark[] => {
      if (!name) return [];
      const below = starAt(index + 1);
      return [
        {
          kind: 'text',
          text: shortened(name, LONGEST.other),
          size: 'caption',
          align: 'center',
          x: below.x,
          y: below.y + armOf(merged, index + 1) * ART + 0.6,
          colour: INK,
          alpha: arrive * DIM_LABEL,
        },
      ];
    }),
  ];
};

const constellation =
  (stars: readonly ProjectMerges[]) =>
  ({ arrive, action, time }: StageMoment): StageMark[] => {
    const lines = LINES.filter(([from, to]) => from < stars.length && to < stars.length).flatMap(([from, to]) => {
      const shown = Math.min(shownAt(action, from), shownAt(action, to));
      return shown > 0 ? dotted(starAt(from), starAt(to), INKS.line, shown * FAINT.line) : [];
    });
    const lead = starAt(0);
    const drop = dotted(
      { x: lead.x, y: lead.y + (ARMS.biggest + 2) * ART },
      { x: lead.x, y: ROAD_LEVEL - 3 * ART },
      TANUKI_ORANGE,
      shownAt(action, 0) * FAINT.drop,
    );
    const crosses = stars.flatMap(({ merged }, index): StageMark[] => {
      const shown = shownAt(action, index);
      if (shown <= 0) return [];
      const arm = Math.max(1, Math.round(armOf(merged, index) * (0.5 + 0.5 * shown)));
      const colour = index === 0 ? TANUKI_ORANGE : arm >= ARMS.some ? INKS.bright : INKS.faint;
      const twinkle = 1 - (index === 0 ? 0.1 : 0.28) * (0.5 - 0.5 * Math.sin(time / 0.52 + index * 1.7));
      return [
        {
          kind: 'pixels',
          ...starAt(index),
          colour,
          alpha: shown * twinkle,
          pixels: index === 0 ? cross(arm, colour, INKS.core, INKS.glint) : cross(arm, colour, INK),
        },
      ];
    });
    return [...lines, ...drop, ...crosses, ...labels(stars, arrive)];
  };

const starKey = (count: number): string[] =>
  count > MOST_STARS
    ? ['One star = one project', `Your ${MOST_STARS} biggest of ${count}`]
    : ['One star = one project'];

export const rangeStage = ({ projectMerges }: Pick<StoryFigures, 'projectMerges'>): FrameStage => {
  const base = { side: 'right' as const, road: ROAD_LEVEL, backdrop: 'stars' as const };
  if (!projectMerges.length) return { ...base, label: 'A night sky with no stars yet' };
  return {
    ...base,
    label: `A star map of ${counted(projectMerges.length, 'project')}`,
    key: { y: 8, lines: starKey(projectMerges.length) },
    scenery: nightClearing,
    marks: constellation(projectMerges.slice(0, MOST_STARS)),
  };
};
