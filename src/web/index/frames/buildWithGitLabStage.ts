import { CANDLE, type Rgb, STONE, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { hash2 } from '../seededRandom';
import {
  ART,
  type ArtPixel,
  clamp,
  type FrameStage,
  pixelRect,
  type StageFocus,
  type StageMark,
  type StageMoment,
  smoother,
} from '../stage';

interface Roof {
  lit: Rgb;
  shade: Rgb;
  ridge: Rgb;
  litTile: Rgb;
  shadeTile: Rgb;
}

const ROOFS: readonly Roof[] = [
  {
    lit: [169, 143, 240],
    shade: [122, 95, 200],
    ridge: [208, 194, 255],
    litTile: [154, 128, 227],
    shadeTile: [106, 80, 184],
  },
  {
    lit: [154, 125, 234],
    shade: [106, 79, 190],
    ridge: [196, 178, 250],
    litTile: [138, 109, 221],
    shadeTile: [92, 66, 174],
  },
];

const YOUR_ROOF: Roof = {
  lit: [255, 142, 79],
  shade: [216, 87, 28],
  ridge: [255, 192, 154],
  litTile: [242, 124, 60],
  shadeTile: [194, 74, 20],
};

const INKS = {
  eave: [58, 54, 88],
  wall: [106, 101, 144],
  wallShade: [78, 74, 112],
  door: [181, 175, 211],
  dark: [42, 39, 51],
  chimney: [122, 90, 112],
  chimneyCap: [160, 122, 144],
  pine: [63, 59, 94],
  pineShade: STONE.deep,
  shrub: [46, 43, 68],
  ground: [36, 34, 51],
  street: [53, 49, 77],
  glint: [255, 216, 191],
  smoke: [201, 188, 242],
} as const satisfies Record<string, Rgb>;

type Size = 's' | 'm' | 'l' | 't';

const SIZES: Record<Size, { wall: number; roof: number; storey: number }> = {
  s: { wall: 5, roof: 5, storey: 3 },
  m: { wall: 7, roof: 6, storey: 4 },
  l: { wall: 9, roof: 7, storey: 5 },
  t: { wall: 5, roof: 8, storey: 3 },
};

interface House {
  size: Size;
  x: number;
  base: number;
  smokes?: boolean;
}

const NEIGHBOURS: readonly House[] = [
  { size: 's', x: -27, base: -37 },
  { size: 'm', x: -16, base: -37, smokes: true },
  { size: 'm', x: 9, base: -37, smokes: true },
  { size: 'm', x: -31, base: -29 },
  { size: 'l', x: -9, base: -29, smokes: true },
  { size: 's', x: 8, base: -29 },
  { size: 'm', x: 16, base: -29 },
  { size: 's', x: 27, base: -29 },
  { size: 'm', x: -24, base: -21 },
  { size: 'm', x: 8, base: -21, smokes: true },
  { size: 'm', x: -29, base: -12 },
  { size: 's', x: 11, base: -12 },
  { size: 'm', x: 21, base: -12, smokes: true },
];

const YOURS: House = { size: 'l', x: -4, base: -9, smokes: true };

const PINES = [
  [-37, -24],
  [-35, -11],
  [-27, -1],
  [34, -20],
  [36, -8],
  [28, 1],
  [-13, -45],
  [19, -43],
] as const;

const SHRUBS = [
  [-6, -20],
  [16, -19],
  [-24, -19],
  [33, -19],
] as const;

const PINE = ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXX.', 'XXXXXXX', '...T...'];

const VILLAGE = { half: 37, middle: -24, rise: 21, fall: 0.55, floor: -3 } as const;
const REVEAL = { from: 0.1, over: 0.7, each: 0.12 } as const;
const GLOW = { reach: 10, pulse: 0.8, least: 0.55 } as const;
const FLICKER = { least: 0.82, rate: 1.5 } as const;
const SMOKE = { puffs: 3, period: 7, rise: 10, sway: 1.3, drift: 3, alpha: 1, neighbour: 0.7 } as const;
const GLYPHS = ['{', '}', ';', '<', '>', '/', '0', '1'] as const;

const roofOf = (house: House) =>
  house === YOURS ? YOUR_ROOF : (ROOFS[Math.floor(hash2(house.x, house.base) * ROOFS.length)] ?? YOUR_ROOF);

const shapeOf = (house: House) => {
  const { wall, roof, storey } = SIZES[house.size];
  const centre = (wall - 1) / 2;
  const top = house.base - roof - storey;
  return { wall, roof, storey, centre, top, eaves: top + roof };
};

const housePixels = (house: House): ArtPixel[] => {
  const { wall, roof, storey, centre, top, eaves } = shapeOf(house);
  const inks = roofOf(house);
  const pixels: ArtPixel[] = [];
  for (let row = 0; row < roof; row++) {
    const reach = Math.floor(((centre + 2) * (row + 1)) / roof + 1e-6);
    for (let dx = -reach; dx <= reach; dx++) {
      const tiled = row % 2 === 1 && (dx + row) % 2 === 0;
      const colour =
        dx === 0
          ? inks.ridge
          : Math.abs(dx) === reach && row > 0
            ? INKS.eave
            : dx < 0
              ? tiled
                ? inks.litTile
                : inks.lit
              : tiled
                ? inks.shadeTile
                : inks.shade;
      pixels.push({ x: house.x + centre + dx, y: top + row, colour });
    }
  }
  if (house.smokes) {
    const stack = top + Math.floor(roof / 2) - 1;
    pixels.push(...pixelRect(house.x + wall - 2, stack, 1, 3, INKS.chimney));
    pixels.push({ x: house.x + wall - 2, y: stack, colour: INKS.chimneyCap });
  }
  pixels.push(
    ...pixelRect(house.x, eaves, wall, storey, INKS.wall),
    ...pixelRect(house.x, eaves, 1, storey, INKS.wallShade),
    ...pixelRect(house.x + wall - 1, eaves, 1, storey, INKS.wallShade),
    ...pixelRect(house.x, eaves, wall, 1, INKS.wallShade),
    ...pixelRect(house.x + centre - 1, house.base - 3, 3, 3, INKS.door),
    ...pixelRect(house.x + centre, house.base - 2, 1, 2, INKS.dark),
  );
  return pixels;
};

const windowsOf = (house: House, index: number, time: number): ArtPixel[] => {
  const { wall, storey, centre, eaves } = shapeOf(house);
  if (house === YOURS) {
    return [
      ...pixelRect(house.x + centre - 1, eaves, 2, 2, TANUKI_ORANGE),
      { x: house.x + centre - 1, y: eaves, colour: INKS.glint },
    ];
  }
  const flicker = FLICKER.least + (1 - FLICKER.least) * Math.sin(FLICKER.rate * time + index);
  const pane = (x: number, y: number, seed: number): ArtPixel =>
    hash2(index, seed) < 0.75 ? { x, y, colour: CANDLE, alpha: flicker } : { x, y, colour: INKS.dark };
  return [
    pane(house.x + centre, storey >= 4 ? eaves : eaves - 1, 1),
    ...(wall >= 7 ? [pane(house.x + 1, eaves + 1, 2), pane(house.x + wall - 2, eaves + 1, 1)] : []),
  ];
};

const pinePixels = ([x, base]: readonly [number, number]): ArtPixel[] =>
  PINE.flatMap((line, row) =>
    [...line].flatMap((mark, column) =>
      mark === '.'
        ? []
        : [
            {
              x: x + column,
              y: base - PINE.length + row,
              colour: mark === 'T' ? INKS.dark : column <= 3 ? INKS.pine : INKS.pineShade,
            },
          ],
    ),
  );

const shrubPixels = ([x, base]: readonly [number, number]): ArtPixel[] => [
  ...pixelRect(x + 1, base - 3, 3, 1, INKS.pineShade),
  ...pixelRect(x, base - 2, 5, 2, INKS.shrub),
  { x: x + 1, y: base - 2, colour: INKS.pine },
];

const GROUND: ArtPixel[] = Array.from({ length: VILLAGE.half * 2 }, (_, index) => {
  const x = index - VILLAGE.half;
  const height = Math.round(VILLAGE.rise * Math.sqrt(Math.max(0, 1 - (Math.abs(x + 0.5) / VILLAGE.half) ** 2)));
  const top = VILLAGE.middle - height;
  const bottom = Math.min(VILLAGE.middle + Math.round(height * VILLAGE.fall), VILLAGE.floor);
  return pixelRect(x, top, 1, bottom - top, INKS.ground);
}).flat();

const STREETS: ArtPixel[] = [
  ...pixelRect(-36, -17, 72, 2, INKS.street),
  ...pixelRect(-1, -36, 3, 19, INKS.street),
  ...pixelRect(-5, -25, 11, 4, INKS.street),
  ...pixelRect(0, -24, 1, 2, INKS.wall),
];

interface Piece {
  pixels: readonly ArtPixel[];
  base: number;
  house?: House;
  order: number;
}

const PIECES: readonly Piece[] = [
  ...NEIGHBOURS.map((house) => ({ pixels: housePixels(house), base: house.base, house })),
  ...PINES.map((pine) => ({ pixels: pinePixels(pine), base: pine[1] })),
  ...SHRUBS.map((shrub) => ({ pixels: shrubPixels(shrub), base: shrub[1] })),
]
  .map((piece, index) => ({ piece, roll: hash2(index, 961) }))
  .sort((one, other) => one.roll - other.roll)
  .map(({ piece }, index, all) => ({
    ...piece,
    order: REVEAL.from + (REVEAL.over * index) / Math.max(1, all.length - 1),
  }))
  .sort((one, other) => one.base - other.base);

const YOUR_HOUSE = housePixels(YOURS);

const at = (pixels: readonly ArtPixel[], colour: Rgb, alpha: number): StageMark => ({
  kind: 'pixels',
  x: 0,
  y: ROAD_LEVEL,
  colour,
  alpha,
  pixels,
});

const shown = (action: number, order: number) => clamp((action - order) / REVEAL.each);

const village = ({ arrive, action }: StageMoment): StageMark[] => {
  const here = smoother(arrive);
  const around = here * shown(action, REVEAL.from);
  const marks = [at(GROUND, INKS.ground, around), at(STREETS, INKS.street, around)];
  for (const { pixels, base, order } of PIECES) {
    if (base > YOURS.base) break;
    marks.push(at(pixels, INKS.wall, here * shown(action, order)));
  }
  marks.push(at(YOUR_HOUSE, YOUR_ROOF.lit, here));
  for (const { pixels, base, order } of PIECES) {
    if (base > YOURS.base) marks.push(at(pixels, INKS.wall, here * shown(action, order)));
  }
  return marks;
};

const lights = ({ arrive, action, time }: StageMoment): StageMark[] => {
  const here = smoother(arrive);
  const { centre, eaves } = shapeOf(YOURS);
  const pulse = GLOW.least + (1 - GLOW.least) * Math.cos(GLOW.pulse * time);
  return [
    {
      kind: 'glow',
      x: (YOURS.x + centre) * ART,
      y: ROAD_LEVEL + eaves * ART,
      reach: GLOW.reach,
      colour: TANUKI_ORANGE,
      alpha: here * pulse,
    },
    at(windowsOf(YOURS, 0, time), TANUKI_ORANGE, here),
    ...PIECES.flatMap(({ house, order }, index) =>
      house ? [at(windowsOf(house, index, time), CANDLE, here * shown(action, order))] : [],
    ),
  ];
};

const smokeOf = (house: House, reveal: number, time: number): StageMark[] => {
  const { wall, roof, top } = shapeOf(house);
  const [x, y] = [house.x + wall - 1.5, top + Math.floor(roof / 2) - 1];
  const phase = house === YOURS ? 0 : hash2(house.x, house.base + 5) * 2 * Math.PI;
  const strength = SMOKE.alpha * (house === YOURS ? 1 : SMOKE.neighbour) * reveal;
  return Array.from({ length: SMOKE.puffs }, (_, puff) => {
    const cycle = time / SMOKE.period + (puff + 0.5) / SMOKE.puffs + phase * 0.37;
    const risen = cycle - Math.floor(cycle);
    const glyph = GLYPHS[Math.floor(hash2(x * 3 + y, puff * 13 + Math.floor(cycle)) * GLYPHS.length)] ?? '0';
    return {
      kind: 'text',
      text: glyph,
      size: 'label',
      align: 'center',
      x: (x + Math.sin(risen * 5 + phase + puff) * SMOKE.sway + risen * SMOKE.drift) * ART,
      y: ROAD_LEVEL + (y - 2 - risen * SMOKE.rise) * ART,
      colour: house === YOURS ? TANUKI_ORANGE : INKS.smoke,
      alpha: strength * Math.sin(Math.PI * risen),
    };
  });
};

const smoke = ({ arrive, action, time }: StageMoment): StageMark[] => [
  ...smokeOf(YOURS, smoother(arrive), time),
  ...PIECES.flatMap(({ house, order }) =>
    house?.smokes ? smokeOf(house, smoother(arrive) * shown(action, order), time) : [],
  ),
];

const yourWindow = (): StageFocus => {
  const { centre, eaves } = shapeOf(YOURS);
  return { x: 0, y: ROAD_LEVEL, art: { x: YOURS.x + centre, y: eaves + 1 } };
};

export const buildWithGitLabStage = (): FrameStage => ({
  label: 'A village of dark houses where the road ends, one lit orange that is yours, its chimney smoking code',
  road: ROAD_LEVEL,
  ground: 'village',
  scenery: village,
  marks: (moment) => [...lights(moment), ...smoke(moment)],
  focus: yourWindow,
});
