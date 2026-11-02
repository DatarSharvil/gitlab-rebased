import { CANDLE, mix, type Rgb, STONE, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { type ArtPixel, type FrameStage, type StageKey, type StageMark, type StageMoment, smooth } from '../stage';
import { hash2 } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';
import { formatFigure } from './frameFigure';

const MOST_PLANKS = { wide: 40, narrow: 16 } as const;
const SMALL_UNITS = [1, 2, 5, 10, 20, 25, 50] as const;
const LARGE_STEPS = [1, 2, 5] as const;
const SPAN = { least: 30, wide: 40, narrow: 36, perPlank: 2.5, short: 2 } as const;
const PLANK_WIDTH = { single: 6, batch: 8, large: 10, largeFrom: 200 } as const;
const RIVER = { half: 11, wander: 5, swell: 4, taper: 24, run: [9, 23], clear: 13 } as const;
const REACH = { wide: { copy: 12, room: 75 }, narrow: { copy: 16, room: 64 } } as const;
const POSTS = [-12, -6, 0, 6, 12] as const;
const FLOW = { speed: 2.2, sparkles: 46, streaks: 38, fade: 6 } as const;
const FLASH = 9;
const SHOWS = { from: -100, over: 20 } as const;

const INKS = {
  water: [37, 30, 64],
  bank: STONE.deep,
  shadow: [12, 8, 30],
  sparkle: [63, 47, 122],
  glint: [106, 79, 184],
  streak: [47, 39, 87],
  lit: TANUKI_ORANGE,
  litAlternate: [214, 86, 28],
  dark: [75, 70, 112],
  darkAlternate: [58, 53, 90],
  edgeLit: [181, 72, 27],
  edgeDark: [46, 42, 69],
  postDark: STONE.shade,
  glowDark: [138, 130, 184],
} as const satisfies Record<string, Rgb>;

const unitOf = (merged: number, most: number): number => {
  const fits = (unit: number) => Math.ceil(merged / unit) <= most;
  const small = SMALL_UNITS.find(fits);
  if (small) return small;
  for (let decade = 100; ; decade *= 10) {
    const step = LARGE_STEPS.find((each) => fits(decade * each));
    if (step) return decade * step;
  }
};

export interface Plank {
  top: number;
  rows: number;
}

export interface Bridge {
  unit: number;
  planks: Plank[];
  width: number;
  river: { top: number; rows: number };
}

export const bridgeOf = (merged: number, mobile: boolean): Bridge => {
  const most = MOST_PLANKS[mobile ? 'narrow' : 'wide'];
  const longest = SPAN[mobile ? 'narrow' : 'wide'];
  const unit = unitOf(merged, most);
  const count = merged > 0 ? Math.ceil(merged / unit) : 0;
  const span = merged > most ? longest : Math.min(longest, Math.max(SPAN.least, Math.round(count * SPAN.perPlank)));
  const top = -SPAN.short - span;
  const edge = (index: number) => top + Math.round((index * span) / count);
  const centre = Math.round(-SPAN.short - span / 2);
  return {
    unit,
    planks: Array.from({ length: count }, (_, index) => ({ top: edge(index), rows: edge(index + 1) - edge(index) })),
    width:
      merged <= most ? PLANK_WIDTH.single : merged <= PLANK_WIDTH.largeFrom ? PLANK_WIDTH.batch : PLANK_WIDTH.large,
    river: { top: centre - RIVER.half, rows: 2 * RIVER.half + 1 },
  };
};

export type PlankState = 'ahead' | 'under' | 'behind';

export const plankUnder = ({ top, rows }: Plank, walker: number): PlankState =>
  walker < top ? 'ahead' : walker < top + rows ? 'under' : 'behind';

interface Banks {
  from: number;
  to: number;
  top: number[];
  bottom: number[];
}

const banksOf = ({ river }: Bridge, mobile: boolean): Banks => {
  const reach = REACH[mobile ? 'narrow' : 'wide'];
  const [from, to] = [-reach.copy, reach.room];
  const centre = river.top + RIVER.half;
  const top: number[] = [];
  const bottom: number[] = [];
  let x = from;
  let offset = 0;
  let half: number = RIVER.half;
  while (x <= to) {
    const [shortest, longest] = RIVER.run;
    let run = shortest + Math.floor(hash2(x, 1) * (longest - shortest));
    if (x <= RIVER.clear && x + run > -RIVER.clear) {
      offset = 0;
      half = RIVER.half;
      run = Math.max(run, RIVER.clear - x + 1);
    } else if (x > from) {
      offset = Math.max(-RIVER.wander, Math.min(RIVER.wander, offset + Math.round((hash2(x, 2) - 0.5) * 6)));
      half = Math.max(
        RIVER.half - RIVER.swell / 2,
        Math.min(RIVER.half + RIVER.swell / 2, half + Math.round((hash2(x, 3) - 0.5) * 3)),
      );
    }
    for (let step = 0; step < run && x <= to; step++, x++) {
      const taper = smooth(Math.min(x - from, to - x) / RIVER.taper);
      const reach = Math.round(half * taper);
      top[x - from] = centre + offset - reach;
      bottom[x - from] = centre + offset + reach;
    }
  }
  return { from, to, top, bottom };
};

const waterAt = (banks: Banks, x: number, y: number): boolean => {
  const index = x - banks.from;
  return x >= banks.from && x <= banks.to && y >= (banks.top[index] ?? 0) && y <= (banks.bottom[index] ?? -1);
};

const riverPixels = (banks: Banks): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  for (let x = banks.from - 1; x <= banks.to + 1; x++) {
    const index = Math.min(Math.max(x - banks.from, 0), banks.to - banks.from);
    for (let y = (banks.top[index] ?? 0) - 1; y <= (banks.bottom[index] ?? 0) + 1; y++) {
      if (waterAt(banks, x, y)) pixels.push({ x, y, colour: INKS.water });
      else if ((x + y) % 2 === 0 && [-1, 1].some((d) => waterAt(banks, x + d, y) || waterAt(banks, x, y + d)))
        pixels.push({ x, y, colour: INKS.bank });
    }
  }
  return pixels;
};

interface Ripple {
  sparkle: boolean;
  y: number;
  start: number;
  speed: number;
  length: number;
  glint: boolean;
}

const ripplesOf = (banks: Banks): Ripple[] => {
  const centre = Math.round(((banks.top[-banks.from] ?? 0) + (banks.bottom[-banks.from] ?? 0)) / 2);
  const ripple = (sparkle: boolean, index: number): Ripple => {
    const seed = sparkle ? 61 : 62;
    return {
      sparkle,
      y: centre + Math.round((hash2(index, seed) - 0.5) * (sparkle ? 19 : 17)),
      start: hash2(index, seed + 10) * (banks.to - banks.from),
      speed: sparkle ? 0.8 + hash2(index, seed + 20) * 0.5 : 0.45 + hash2(index, seed + 20) * 0.35,
      length: sparkle ? 1 : 3 + Math.floor(hash2(index, seed + 30) * 4),
      glint: sparkle && hash2(index, seed + 40) < 0.15,
    };
  };
  return [
    ...Array.from({ length: FLOW.sparkles }, (_, index) => ripple(true, index)),
    ...Array.from({ length: FLOW.streaks }, (_, index) => ripple(false, index)),
  ];
};

const flowPixels = (banks: Banks, ripples: readonly Ripple[], time: number): ArtPixel[] => {
  const span = banks.to - banks.from;
  return ripples.flatMap<ArtPixel>(({ sparkle, y, start, speed, length, glint }) => {
    const along = (((start + time * FLOW.speed * speed) % span) + span) % span;
    const x = banks.from + Math.floor(along);
    const inside = (column: number) => waterAt(banks, column, y - 1) && waterAt(banks, column, y + 2);
    if (!inside(x) || !inside(Math.min(banks.to, x + length))) return [];
    const alpha = Math.min(1, along / FLOW.fade, (span - along) / FLOW.fade);
    if (!sparkle)
      return Array.from({ length }, (_, step) => ({ x: x + step, y, colour: INKS.streak, alpha: 0.8 * alpha }));
    const colour = glint ? INKS.glint : INKS.sparkle;
    return [
      { x, y, colour, alpha: 0.75 * alpha },
      { x: x + 1, y: y + 1, colour, alpha: 0.75 * alpha },
      { x, y: y + 2, colour, alpha: 0.75 * alpha },
    ];
  });
};

const plankPixels = ({ planks, width }: Bridge, walker: number, time: number): ArtPixel[] =>
  planks.flatMap((plank, index) => {
    const state = plankUnder(plank, walker);
    const flash = 0.5 + 0.5 * Math.cos(time * FLASH);
    const face =
      state === 'under'
        ? mix(TANUKI_ORANGE, CANDLE, flash)
        : state === 'ahead'
          ? index % 2
            ? INKS.darkAlternate
            : INKS.dark
          : index % 2
            ? INKS.litAlternate
            : INKS.lit;
    const edge = state === 'ahead' ? INKS.edgeDark : INKS.edgeLit;
    return Array.from({ length: plank.rows * width }, (_, cell) => {
      const [row, column] = [Math.floor(cell / width), cell % width];
      return {
        x: column - width / 2,
        y: plank.top + row,
        colour: (row === 0 && plank.rows > 2) || column === 0 || column === width - 1 ? edge : face,
      };
    });
  });

const postPixels = ({ planks, width, river }: Bridge, walker: number): ArtPixel[] => {
  if (!planks.length) return [];
  const centre = river.top + RIVER.half;
  return POSTS.flatMap((offset) => {
    const lit = walker >= centre + offset;
    return [-width / 2 - 3, width / 2 + 1].flatMap((x) => [
      { x, y: centre + offset, colour: lit ? TANUKI_ORANGE : INKS.postDark },
      { x: x + 1, y: centre + offset, colour: lit ? CANDLE : INKS.glowDark },
      { x, y: centre + offset + 1, colour: lit ? INKS.edgeLit : INKS.edgeDark },
      { x: x + 1, y: centre + offset + 1, colour: lit ? TANUKI_ORANGE : INKS.postDark },
    ]);
  });
};

const shadowPixels = ({ planks, width, river }: Bridge): ArtPixel[] =>
  planks.length
    ? Array.from({ length: (width + 1) * (river.rows - 2) }, (_, cell) => ({
        x: -width / 2 + 1 + (cell % (width + 1)),
        y: river.top + 1 + Math.floor(cell / (width + 1)),
        colour: INKS.shadow,
        alpha: 0.55,
      }))
    : [];

const keyOf = ({ unit, planks }: Bridge): StageKey | undefined =>
  planks.length
    ? { lines: [unit === 1 ? 'One plank = one merged change' : `One plank = ${formatFigure(unit)} merged changes`] }
    : undefined;

const crossing = (merged: number, mobile: boolean): Pick<FrameStage, 'key' | 'marks'> => {
  const bridge = bridgeOf(merged, mobile);
  const banks = banksOf(bridge, mobile);
  const river = [...riverPixels(banks), ...shadowPixels(bridge)];
  const ripples = ripplesOf(banks);
  const key = keyOf(bridge);
  return {
    ...(key ? { key } : {}),
    marks: ({ walker, time }: StageMoment): StageMark[] => {
      const alpha = smooth((walker - SHOWS.from) / SHOWS.over);
      const road = (pixels: readonly ArtPixel[]): StageMark => ({
        kind: 'road',
        x: 0,
        y: 0,
        colour: INKS.water,
        alpha,
        pixels,
      });
      return [
        road(river),
        road(flowPixels(banks, ripples, time)),
        road([...plankPixels(bridge, walker, time), ...postPixels(bridge, walker)]),
      ];
    },
  };
};

export const bridgeStage = ({ totalMergedMRs }: Pick<StoryFigures, 'totalMergedMRs'>): FrameStage => ({
  label: totalMergedMRs
    ? `A bridge of planks over a river, ${counted(totalMergedMRs, 'merged change')}`
    : 'A river with no bridge across it yet',
  side: 'left',
  road: ROAD_LEVEL,
  straight: SPAN.wide + SPAN.short,
  ground: 'meadow',
  ...crossing(totalMergedMRs, false),
  narrow: crossing(totalMergedMRs, true),
});
