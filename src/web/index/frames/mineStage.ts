import type { Clearing } from '../backdrop';
import { roundUnit } from '../figureFormat';
import {
  BARK,
  CANDLE,
  LAVENDER,
  ORANGE,
  type Rgb,
  STONE,
  TANUKI_ORANGE,
  TANUKI_PINK,
  TANUKI_PURPLE,
  WHITE,
} from '../palette';
import { counted } from '../phrases';
import { ROAD_LEVEL } from '../road';
import { hash2 } from '../seededRandom';
import {
  ART,
  type ArtPixel,
  type FrameStage,
  pixelRect,
  type StageFocus,
  type StageMark,
  type StageMoment,
  smooth,
} from '../stage';
import type { StoryFigures } from '../storyFigures';

const MOST_GEMS = 99;

const LEFT = 38;
const RAIL = 47;
const CART = { left: 19, top: 35, width: 32 } as const;
const HEAP = { left: CART.left + 1, bottom: CART.top - 2, across: 15, gem: 2 } as const;
const LANTERN = { x: 22, y: 13 } as const;
const GLOW = { reach: 14, alpha: 0.28, flicker: 0.15, pace: 4.3, quiver: 0.05, quiverPace: 14 } as const;
const SPARKLE = { from: 0.8, every: 1.8, faintest: 0.1, count: 2 } as const;
const DROP_BY = 0.75;
const EMPTY_CART = { x: CART.left + CART.width / 2 - LEFT, y: CART.top - RAIL } as const;

export const MINE_CLEARING: Clearing = { up: 12, down: 4.5 };

const TIMBER: Rgb = [107, 78, 61];
const TIMBER_DARK: Rgb = [78, 56, 45];
const CRATE_SLOT: Rgb = [90, 66, 53];
const LANTERN_FRAME: Rgb = [46, 42, 69];
const RAIL_DARK: Rgb = [42, 39, 51];
const TIE: Rgb = [58, 54, 80];
const ORE: Rgb = [75, 70, 112];
const CART_EDGE: Rgb = [46, 43, 68];
const CART_SIDE: Rgb = [63, 58, 99];
const SHADOW: Rgb = [0, 0, 0];
const GEM_INKS: readonly Rgb[] = [TANUKI_ORANGE, TANUKI_PINK, LAVENDER, CANDLE, TANUKI_PURPLE];

export const gemUnit = (contributions: number): number => roundUnit(contributions, MOST_GEMS);

export interface Gem {
  x: number;
  y: number;
  colour: Rgb;
}

export const gemsFor = (contributions: number): Gem[] => {
  if (contributions <= 0) return [];
  let left = Math.ceil(contributions / gemUnit(contributions));
  const gems: Gem[] = [];
  for (let row = 0; left > 0; row++) {
    const room = HEAP.across - row;
    const count = Math.min(room, left);
    for (let index = 0; index < count; index++) {
      gems.push({
        x: HEAP.left + row + room - count + index * HEAP.gem - LEFT,
        y: HEAP.bottom - row * HEAP.gem - RAIL,
        colour: GEM_INKS[Math.floor(hash2(gems.length, 7) * GEM_INKS.length)] ?? TANUKI_ORANGE,
      });
    }
    left -= count;
  }
  return gems;
};

const at = (x: number, y: number, width: number, height: number, colour: Rgb): ArtPixel[] =>
  pixelRect(x - LEFT, y - RAIL, width, height, colour);

const timberPixels = (): ArtPixel[] => [
  ...at(10, 6, 3, 41, TIMBER),
  ...at(57, 6, 3, 41, TIMBER),
  ...at(8, 5, 54, 3, TIMBER),
  ...at(8, 5, 54, 1, BARK),
  ...at(10, 6, 1, 41, BARK),
  ...at(57, 6, 1, 41, BARK),
  ...at(13, 8, 2, 2, TIMBER_DARK),
  ...at(55, 8, 2, 2, TIMBER_DARK),
  ...at(9, 46, 5, 1, TIMBER_DARK),
  ...at(56, 46, 5, 1, TIMBER_DARK),
];

const lanternPixels = (): ArtPixel[] => {
  const { x, y } = LANTERN;
  return [
    ...at(x + 1, 8, 1, 5, STONE.shade),
    ...at(x, y, 3, 1, LANTERN_FRAME),
    ...at(x, y + 1, 1, 3, LANTERN_FRAME),
    ...at(x + 2, y + 1, 1, 3, LANTERN_FRAME),
    ...at(x + 1, y + 1, 1, 3, CANDLE),
    ...at(x, y + 4, 3, 1, LANTERN_FRAME),
  ];
};

const railPixels = (): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  for (let x = 2; x < 76; x++) pixels.push(...at(x, RAIL, 1, 1, x % 3 ? STONE.shade : RAIL_DARK));
  for (let x = 2; x < 76; x += 3) pixels.push(...at(x, RAIL + 1, 2, 1, TIE));
  return pixels;
};

const rockPixels = (): ArtPixel[] =>
  (
    [
      [1, 41, 6, 5],
      [5, 43, 5, 3],
      [0, 44, 3, 2],
    ] as const
  ).flatMap(([x, y, width, height]) => [
    ...at(x, y, width, height, TIE),
    ...at(x, y, width, 1, ORE),
    ...at(x, y, 1, height, ORE),
  ]);

const cartPixels = (): ArtPixel[] => {
  const { left, top, width } = CART;
  const pixels: ArtPixel[] = [];
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < 10; y++) {
      if (y >= 8 && (x < 2 || x > width - 3)) continue;
      const edge = x === 0 || x === width - 1 || y === 9;
      pixels.push(...at(left + x, top + y, 1, 1, edge ? CART_EDGE : y % 3 === 0 ? ORE : CART_SIDE));
    }
  }
  return [
    ...pixels,
    ...at(left + 5, top + 10, 4, 2, RAIL_DARK),
    ...at(left + width - 9, top + 10, 4, 2, RAIL_DARK),
    ...at(left + 6, top + 10, 2, 1, STONE.shade),
    ...at(left + width - 8, top + 10, 2, 1, STONE.shade),
  ];
};

const pickaxePixels = (): ArtPixel[] => [
  ...Array.from({ length: 15 }, (_, step) =>
    at(Math.round(13 + step * 0.3), 46 - step, 1, 1, step < 2 ? TIMBER_DARK : BARK),
  ).flat(),
  ...at(13, 31, 8, 1, STONE.face),
  ...at(13, 32, 1, 1, STONE.shade),
  ...at(20, 32, 1, 1, STONE.shade),
  ...at(21, 32, 1, 1, STONE.cap),
];

const cratePixels = (): ArtPixel[] => [
  ...at(64, 37, 10, 10, TIMBER),
  ...at(64, 37, 10, 1, BARK),
  ...at(64, 37, 1, 10, BARK),
  ...at(64, 41, 10, 1, TIMBER_DARK),
  ...at(68, 37, 1, 10, TIMBER_DARK),
  ...at(73, 37, 1, 10, TIMBER_DARK),
  ...at(65, 38, 3, 3, CRATE_SLOT),
];

const MINE_PIXELS = [
  ...timberPixels(),
  ...lanternPixels(),
  ...railPixels(),
  ...rockPixels(),
  ...cartPixels(),
  ...pickaxePixels(),
  ...cratePixels(),
];

const gemPixels = ({ x, y, colour }: Gem): ArtPixel[] => [
  ...pixelRect(x, y, HEAP.gem, HEAP.gem, colour),
  { x, y, colour: WHITE, alpha: 0.4 },
  { x: x + 1, y: y + 1, colour: SHADOW, alpha: 0.25 },
];

const flicker = (time: number) =>
  time
    ? 1 - GLOW.flicker + GLOW.flicker * Math.sin(time * GLOW.pace) + GLOW.quiver * Math.sin(time * GLOW.quiverPace)
    : 1;

const lanternGlow = (time: number, alpha: number): StageMark => ({
  kind: 'glow',
  x: (LANTERN.x + 1.5 - LEFT) * ART,
  y: ROAD_LEVEL + (LANTERN.y + 2.5 - RAIL) * ART,
  reach: GLOW.reach,
  colour: ORANGE,
  alpha: alpha * GLOW.alpha * flicker(time),
});

const sparkles = (gems: readonly Gem[], time: number, alpha: number): StageMark[] => {
  if (!time || !gems.length) return [];
  return Array.from({ length: SPARKLE.count }, (_, index) => {
    const turn = time / SPARKLE.every + index / SPARKLE.count;
    const shine = Math.sin(Math.PI * (turn % 1));
    const gem = gems[Math.floor(hash2(index, Math.floor(turn)) * gems.length)];
    if (!gem || shine < SPARKLE.faintest) return [];
    const pixels = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ].map(([dx = 0, dy = 0]) => ({ x: gem.x + dx, y: gem.y + dy, colour: WHITE }));
    return [{ kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: WHITE, alpha: alpha * shine, pixels } as const];
  }).flat();
};

const restOf = (gems: readonly Gem[]): StageFocus => {
  const top = gems.reduce<Gem | undefined>((best, gem) => (best && best.y <= gem.y ? best : gem), undefined);
  return { x: 0, y: ROAD_LEVEL, art: top ? { x: top.x + 1, y: top.y + 1 } : EMPTY_CART };
};

const labelOf = (contributions: number, gems: number) => {
  if (!gems) return 'An empty mine cart on its rail, no gems yet';
  const unit = gemUnit(contributions);
  const holding = `A mine cart on its rail holding ${counted(gems, 'gem')}`;
  return unit === 1 ? holding : `${holding}, one for every ${counted(unit, 'contribution')}`;
};

export const mineStage = ({ contributions }: Pick<StoryFigures, 'contributions'>): FrameStage => {
  const gems = gemsFor(contributions);
  const rest = restOf(gems);
  return {
    label: labelOf(contributions, gems.length),
    road: ROAD_LEVEL,
    ground: 'under',
    clearing: MINE_CLEARING,
    focus: () => rest,
    ...(gems.length ? { key: { lines: [`1 gem = ${counted(gemUnit(contributions), 'contribution')}`] } } : {}),
    scenery: ({ arrive, time }: StageMoment) => [
      { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: TIMBER, alpha: smooth(arrive), pixels: MINE_PIXELS },
      lanternGlow(time, smooth(arrive)),
    ],
    marks: ({ arrive, time }: StageMoment) => {
      const shown = gems.slice(0, Math.round(gems.length * smooth(arrive / DROP_BY)));
      return [
        ...shown.map(
          (gem): StageMark => ({
            kind: 'pixels',
            x: 0,
            y: ROAD_LEVEL,
            colour: gem.colour,
            alpha: smooth(arrive),
            pixels: gemPixels(gem),
          }),
        ),
        ...(arrive >= SPARKLE.from ? sparkles(shown, time, smooth(arrive)) : []),
      ];
    },
  };
};
