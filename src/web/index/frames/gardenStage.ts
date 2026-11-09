import type { Clearing } from '../backdrop';
import { formatFigure } from '../figureFormat';
import { CANDLE, INK, LAVENDER, mix, type Rgb, TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE } from '../palette';
import { counted, shortened } from '../phrases';
import { ROAD_LEVEL } from '../road';
import { hash2 } from '../seededRandom';
import {
  ART,
  type ArtPixel,
  checked,
  clamp,
  type FrameStage,
  type Layout,
  type StageFocus,
  type StageMark,
  type StageMoment,
  smooth,
} from '../stage';
import type { ProjectMerges, StoryFigures } from '../storyFigures';

const SLOTS = [
  [0, 0],
  [-0.46, 0.34],
  [0.46, 0.3],
  [-0.8, 0.62],
  [0.8, 0.58],
  [-0.24, 0.74],
  [0.24, 0.7],
  [-0.64, 0.9],
  [0.64, 0.88],
] as const;

export const MOST_FLOWERS = SLOTS.length;

const FIELD = { half: 6, stem: 34, shorter: 0.55 } as const;
const HEAD = { least: 2.5, more: 3.5, ring: 0.66, petal: 0.38, core: 0.24 } as const;
const NAMED: Record<Layout, number> = { wide: 3, narrow: 1 };
const LONGEST = { biggest: 18, other: 14 } as const;
const LABEL = { gap: 0.3, line: 0.75, dim: 0.75, rounding: 1.12 } as const;
const CLEARING = { above: 1.6, below: 4 } as const;
const SOIL = { x: 0, y: ROAD_LEVEL } as const;
const SEED = { period: 4.2, salt: 181, across: 2.5, up: 2.8, reach: 6.3, size: 0.2 } as const;

const INKS = {
  stem: [75, 107, 78],
  leaf: [95, 138, 98],
  grey: [71, 66, 94],
  shade: [58, 54, 80],
  core: [201, 188, 242],
  soil: [46, 42, 69],
} as const satisfies Record<string, Rgb>;

const RAMP: readonly Rgb[] = [[238, 240, 248], TANUKI_PINK, TANUKI_ORANGE, [246, 242, 255], TANUKI_PURPLE];

const ramp = (at: number): Rgb => {
  const u = Math.min(0.999, Math.max(0, at)) * (RAMP.length - 1);
  const index = Math.floor(u);
  return mix(RAMP[index] ?? INK, RAMP[index + 1] ?? INK, u - index);
};

const radiusOf = (merged: number, most: number) => HEAD.least + HEAD.more * Math.sqrt(merged / Math.max(1, most));

const petalsOf = (share: number) => (share > 0.5 ? 8 : share > 0.2 ? 7 : 6);

const disc = (radius: number): [number, number][] => {
  const reach = Math.ceil(radius);
  const cells: [number, number][] = [];
  for (let y = -reach; y <= reach; y++)
    for (let x = -reach; x <= reach; x++) if (x * x + y * y <= radius * radius) cells.push([x, y]);
  return cells;
};

const head = (radius: number, petals: number, turn: number, biggest: boolean, shimmer: number): ArtPixel[] => {
  const seen = new Set<string>();
  const pixels: ArtPixel[] = [];
  const put = (x: number, y: number, colour: Rgb) => {
    const key = `${x},${y}`;
    if (seen.has(key)) return;
    seen.add(key);
    pixels.push({ x, y, colour });
  };
  for (const [x, y] of disc(radius * HEAD.core)) put(x, y, biggest ? CANDLE : INKS.core);
  for (let petal = 0; petal < petals; petal++) {
    const angle = turn + (petal * 2 * Math.PI) / petals;
    const [px, py] = [Math.cos(angle) * radius * HEAD.ring, Math.sin(angle) * radius * HEAD.ring];
    const coloured = biggest || petal % 2 === 0;
    for (const [dx, dy] of disc(Math.max(1, radius * HEAD.petal))) {
      const [x, y] = [Math.round(px + dx), Math.round(py + dy)];
      if (Math.hypot(x, y) < radius * HEAD.core || Math.hypot(x, y) > radius + 0.5) continue;
      put(
        x,
        y,
        coloured ? ramp((x / radius + y / radius) * 0.25 + 0.5 + shimmer) : checked(x, y) ? INKS.grey : INKS.shade,
      );
    }
  }
  return pixels;
};

const stem = (length: number, sway: number): ArtPixel[] =>
  Array.from({ length: Math.max(0, Math.round(length)) }, (_, step) => {
    const along = step / Math.max(1, length);
    const x = Math.round(sway * along * along);
    const pixels: ArtPixel[] = [{ x, y: -step - 1, colour: INKS.stem }];
    if (step === Math.round(length * 0.35))
      pixels.push({ x: x + 1, y: -step - 1, colour: INKS.leaf }, { x: x + 2, y: -step - 1, colour: INKS.leaf });
    return pixels;
  }).flat();

interface Flower {
  x: number;
  radius: number;
  stem: number;
  petals: number;
  name: string | null;
  merged: number;
}

const flowersOf = (garden: readonly ProjectMerges[]): Flower[] => {
  const most = garden[0]?.merged ?? 1;
  return garden.map(({ name, merged }, index) => {
    const [across, shorter] = SLOTS[index] ?? SLOTS[0];
    const radius = radiusOf(merged, most);
    return {
      x: across * FIELD.half,
      radius,
      stem: FIELD.stem * (1 - shorter * FIELD.shorter) - radius,
      petals: petalsOf(merged / Math.max(1, most)),
      name,
      merged,
    };
  });
};

const headTop = ({ radius, stem: length }: Flower) => ROAD_LEVEL - (Math.round(length) + 1 + radius) * ART;

const labelTop = (flower: Flower) => ROAD_LEVEL - (ROAD_LEVEL - headTop(flower)) * LABEL.rounding - LABEL.gap;

const bloomOf = ({ x, stem: length }: Flower): StageFocus => ({
  x,
  y: ROAD_LEVEL,
  art: { x: 0.5, y: -Math.round(length) - 0.5 },
});

const clearingOf = (flowers: readonly Flower[]): Clearing => {
  const top = Math.min(...flowers.map(labelTop));
  return {
    up: ROAD_LEVEL - top + LABEL.line + CLEARING.above,
    down: CLEARING.below,
  };
};

const groundPixels = (): ArtPixel[] => {
  const half = Math.round(FIELD.half / ART);
  return Array.from({ length: half * 2 + 1 }, (_, step) => step - half).flatMap((x): ArtPixel[] => {
    if (Math.abs(x) > half - 4 && x % 2) return [];
    const soil: ArtPixel = { x, y: 0, colour: x % 3 ? INKS.soil : INKS.shade };
    return (x * 7) % 11 === 0 ? [soil, { x, y: -1, colour: INKS.grey }] : [soil];
  });
};

const GROUND = groundPixels();

const ground = ({ arrive }: StageMoment): StageMark[] => [
  { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: INKS.soil, alpha: arrive, pixels: GROUND },
];

const seeds = (flowers: readonly Flower[], { arrive, time }: StageMoment): StageMark[] =>
  time
    ? flowers.flatMap((flower, index) =>
        Array.from({ length: 1 + Math.round((flower.merged / (flowers[0]?.merged ?? 1)) * 3) }, (_, seed) => {
          const drift = (time / SEED.period + hash2(index, seed + SEED.salt)) % 1;
          const x = flower.x + drift * SEED.across;
          const y = headTop(flower) + flower.radius * ART - drift * SEED.up + Math.sin(drift * 9 + seed) * ART * 2;
          return { x, y, drift };
        })
          .filter(({ x }) => x <= SEED.reach)
          .map(
            ({ x, y, drift }): StageMark => ({
              kind: 'square',
              x,
              y,
              size: SEED.size,
              colour: INK,
              alpha: arrive * (1 - drift) * 0.9,
            }),
          ),
      )
    : [];

const grownAt = (action: number, index: number) => clamp((action * 1.35 - index * 0.08) / 0.18);

const labels = (flowers: readonly Flower[], named: number, { arrive, action }: StageMoment): StageMark[] =>
  flowers.slice(0, named).flatMap((flower, index): StageMark[] => {
    const alpha = arrive * clamp((action * 1.35 - index * 0.08 - 0.15) / 0.18);
    if (!flower.name || alpha <= 0) return [];
    const top = labelTop(flower);
    if (index > 0)
      return [
        {
          kind: 'text',
          text: shortened(flower.name, LONGEST.other),
          size: 'caption',
          align: 'center',
          x: flower.x,
          y: top,
          colour: INK,
          alpha: alpha * LABEL.dim,
        },
      ];
    return [
      {
        kind: 'text',
        text: shortened(flower.name, LONGEST.biggest),
        size: 'label',
        align: 'center',
        x: flower.x,
        y: top - LABEL.line,
        colour: TANUKI_ORANGE,
        alpha,
      },
      {
        kind: 'text',
        text: counted(flower.merged, 'change'),
        size: 'caption',
        align: 'center',
        x: flower.x,
        y: top,
        colour: INK,
        alpha,
      },
    ];
  });

const flowerMarks =
  (flowers: readonly Flower[], layout: Layout) =>
  (moment: StageMoment): StageMark[] => {
    const { arrive, action, time } = moment;
    const grown = flowers.flatMap((flower, index): StageMark[] => {
      const { x, radius, stem: length, petals } = flower;
      const grows = grownAt(action, index);
      if (grows <= 0) return [];
      const sway = time ? Math.sin(time / 1.8) * (1.2 + index * 0.15) : 0;
      const tall = length * smooth(grows);
      const bloom = smooth((grows - 0.5) / 0.5);
      const top = Math.round(sway);
      const shimmer = time ? Math.sin(time / 2.6 + index) * 0.12 : 0;
      const pixels = [
        ...stem(tall, sway),
        ...(bloom > 0 ? head(radius * bloom, petals, index * 0.7 + time / 9, index === 0, shimmer) : []).map(
          (pixel) => ({ ...pixel, x: pixel.x + top, y: pixel.y - Math.round(tall) - 1 }),
        ),
      ];
      return [{ kind: 'pixels', x, y: ROAD_LEVEL, colour: LAVENDER, alpha: arrive, pixels }];
    });
    return [...grown, ...(grown.length ? seeds(flowers, moment) : []), ...labels(flowers, NAMED[layout], moment)];
  };

export const gardenStage = ({ projectMerges }: Pick<StoryFigures, 'projectMerges'>): FrameStage => {
  const base = { road: ROAD_LEVEL, ground: 'field' as const };
  const garden = projectMerges.slice(1);
  if (!garden.length) return { ...base, label: 'A bare garden, no flowers beyond camp yet', focus: () => SOIL };
  const more = garden.length - MOST_FLOWERS;
  const flowers = flowersOf(garden.slice(0, MOST_FLOWERS));
  return {
    ...base,
    label: `A garden of ${counted(garden.length, 'flower')}, one for each project beyond camp`,
    key: {
      lines: more > 0 ? ['One flower = one project', `+${formatFigure(more)} more`] : ['One flower = one project'],
    },
    clearing: clearingOf(flowers),
    focus: () => (flowers[0] ? bloomOf(flowers[0]) : SOIL),
    scenery: ground,
    marks: flowerMarks(flowers, 'wide'),
    narrow: { marks: flowerMarks(flowers, 'narrow') },
  };
};
