import { HOT, INK, MUTED_INK, mix, ORANGE, PEACH, PINK, type Rgb } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, type FrameStage, lerp, type StageMark, type StageMoment, smoother } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { MONTHS, type Peak, peakOf } from './climbFrame';
import { counted } from './frameCopy';

const ROCK = {
  snow: [154, 149, 181],
  light: [124, 117, 155],
  face: [94, 88, 120],
  shadow: [71, 66, 94],
  deep: [52, 48, 74],
} as const satisfies Record<string, Rgb>;

const DAWN = {
  core: [255, 240, 230],
  inner: [255, 201, 166],
  outer: [252, 109, 38],
  ember: [255, 154, 94],
} as const satisfies Record<string, Rgb>;

const LETTERS = 'JFMAMJJASOND';
const MONTH_WIDTH = 6;
const REACH = 44;
const PEAK = { height: 48, slope: 0.5, cap: 5 } as const;
const HILL = { least: 3, tallest: 28, slope: 0.8 } as const;
const EDGE = 1.3;
const FOOT = 5;
const SHADED = 0.45;
const STAIRS = [
  [-0.5, 0],
  [-0.27, 0],
  [-0.27, 0.4],
  [-0.14, 0.4],
  [-0.14, 0.65],
  [-0.03, 0.65],
  [-0.03, 0.92],
  [0, 0.92],
] as const;
const RIM = { rows: 30, hot: 7, peach: 18 } as const;
const SUN = { radius: 5, core: 2.2, inner: 3.8, beside: 26, above: 12, below: 1.5 } as const;
const GLOW = { warm: 26, wide: 44, wideAlpha: 0.6 } as const;
const LABEL = { beside: 1.6, below: 0.6, line: 0.85 } as const;
const LETTER_Y = ROAD_LEVEL + 1.5;
const COUNT = { above: 0.5, apart: 4, raised: 0.5 } as const;
const KEY_Y = 8;

const columnOf = (month: number) => (month - 5.5) * MONTH_WIDTH;

const monthX = (month: number) => columnOf(month) * ART;

const summitY = (height: number) => ROAD_LEVEL - height * ART;

const heightsOf = (monthlyMerges: readonly number[], peak: Peak | null): number[] =>
  monthlyMerges.map((count, month) => {
    if (!peak) return HILL.least;
    if (month === peak.month) return PEAK.height;
    return Math.round(HILL.least + ((HILL.tallest - HILL.least) * count) / peak.merged);
  });

const rock = (x: number, y: number, height: number, half: number, capped: boolean): Rgb => {
  const dithered = ((x + y) & 1) === 0;
  if (capped && y + height < PEAK.cap) return x <= 0 ? ROCK.snow : ROCK.light;
  if (x <= 0) {
    if (x <= -half + EDGE) return ROCK.light;
    return y >= -FOOT && dithered ? ROCK.shadow : ROCK.face;
  }
  if (x >= half - EDGE) return ROCK.face;
  return y >= -height * SHADED && dithered ? ROCK.deep : ROCK.shadow;
};

const mountain = (month: number, height: number, capped: boolean): ArtPixel[] => {
  const slope = capped ? PEAK.slope : HILL.slope;
  const pixels: ArtPixel[] = [];
  for (let y = -Math.floor(height); y <= -1; y++) {
    const half = (y + height) * slope;
    for (let x = Math.floor(-half); x <= Math.ceil(half); x++) {
      if (Math.abs(columnOf(month) + x) > REACH) continue;
      pixels.push({ x, y, colour: rock(x, y, height, half, capped) });
    }
  }
  return pixels;
};

const stairs = (): { x: number; y: number }[] => {
  const steps: { x: number; y: number }[] = [];
  STAIRS.slice(1).forEach(([toX, toY], index) => {
    const [fromX, fromY] = STAIRS[index] ?? STAIRS[0];
    const [x0, y0, x1, y1] = [fromX, fromY, toX, toY].map((at) => Math.round(at * PEAK.height));
    const length = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let step = index === 0 ? 0 : 1; step <= length; step++) {
      const t = length ? step / length : 0;
      steps.push({ x: Math.round(lerp(x0, x1, t)), y: -Math.round(lerp(y0, y1, t)) - 1 });
    }
  });
  return steps;
};

const STEPS = stairs();

const walkedPath = (month: number, action: number): ArtPixel[] =>
  STEPS.slice(0, Math.ceil(smoother(action) * STEPS.length)).flatMap(({ x, y }, index) =>
    Math.abs(columnOf(month) + x) > REACH ? [] : [{ x, y, colour: mix(ORANGE, PEACH, (index / STEPS.length) ** 3) }],
  );

const rimLight = (side: number): ArtPixel[] =>
  Array.from({ length: RIM.rows }, (_, row) => ({
    x: side * Math.round(row * PEAK.slope),
    y: row - PEAK.height,
    colour: row < RIM.hot ? DAWN.core : row < RIM.peach ? DAWN.inner : DAWN.ember,
    alpha: 0.85,
  }));

const towardsSun = (peak: Peak) => (monthX(peak.month) <= 0 ? 1 : -1);

const sunColour = (d: number): Rgb => (d < SUN.core ? DAWN.core : d < SUN.inner ? DAWN.inner : DAWN.outer);

const sunDisc = (y: number): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  for (let dy = -SUN.radius; dy <= SUN.radius; dy++) {
    if (y + (dy + 1) * ART > ROAD_LEVEL) continue;
    for (let dx = -SUN.radius; dx <= SUN.radius; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= SUN.radius + 0.3) pixels.push({ x: dx, y: dy, colour: sunColour(d) });
    }
  }
  return pixels;
};

const sunrise =
  (peak: Peak) =>
  ({ action }: StageMoment): StageMark[] => {
    const rise = smoother(action);
    const x = monthX(peak.month) + towardsSun(peak) * SUN.beside * ART;
    const y = lerp(ROAD_LEVEL + SUN.below, summitY(PEAK.height) - SUN.above * ART, rise);
    return [
      { kind: 'glow', x, y, reach: GLOW.wide, colour: PINK, alpha: rise * GLOW.wideAlpha },
      { kind: 'glow', x, y, reach: GLOW.warm, colour: ORANGE, alpha: rise },
      { kind: 'pixels', x: x - ART / 2, y, colour: DAWN.outer, alpha: Math.min(1, action * 1.5), pixels: sunDisc(y) },
    ];
  };

const crowded = (heights: readonly number[], month: number) =>
  month % 2 === 1 &&
  [month - 1, month + 1].some(
    (beside) => Math.abs((heights[beside] ?? -COUNT.apart * 2) - (heights[month] ?? 0)) <= COUNT.apart,
  );

const countMarks = (monthlyMerges: readonly number[], heights: readonly number[], peak: Peak, alpha: number) =>
  monthlyMerges.flatMap((count, month): StageMark[] =>
    month === peak.month
      ? []
      : [
          {
            kind: 'text',
            text: `${count}`,
            x: monthX(month),
            y: summitY(heights[month] ?? HILL.least) - COUNT.above - (crowded(heights, month) ? COUNT.raised : 0),
            size: 'caption',
            align: 'center',
            colour: MUTED_INK,
            alpha: 0.7 * alpha,
          },
        ],
  );

const summitMarks = (peak: Peak, alpha: number): StageMark[] => {
  const side = towardsSun(peak);
  const x = monthX(peak.month) + side * LABEL.beside;
  const y = summitY(PEAK.height) + LABEL.below;
  const align = side > 0 ? 'left' : 'right';
  return [
    { kind: 'text', text: MONTHS[peak.month], x, y, size: 'label', align, colour: ORANGE, alpha },
    {
      kind: 'text',
      text: counted(peak.merged, 'change'),
      x,
      y: y + LABEL.line,
      size: 'label',
      align,
      colour: INK,
      alpha,
    },
  ];
};

const rangeMarks =
  (monthlyMerges: readonly number[], peak: Peak | null) =>
  ({ arrive, action }: StageMoment): StageMark[] => {
    const heights = heightsOf(monthlyMerges, peak);
    const shown = smoother(arrive);
    const order = [...heights.keys()].sort((a, b) => (monthlyMerges[a] ?? 0) - (monthlyMerges[b] ?? 0));
    const ranges: StageMark[] = order
      .filter((month) => month !== peak?.month)
      .map((month) => ({
        kind: 'pixels',
        x: monthX(month) - ART / 2,
        y: ROAD_LEVEL,
        colour: ROCK.face,
        alpha: shown,
        pixels: mountain(month, heights[month] ?? HILL.least, false),
      }));
    const letters: StageMark[] = [...LETTERS].map((letter, month) => ({
      kind: 'text',
      text: letter,
      x: monthX(month),
      y: LETTER_Y,
      size: 'label',
      align: 'center',
      colour: month === peak?.month ? ORANGE : MUTED_INK,
      alpha: shown,
    }));
    if (!peak) return [...ranges, ...letters];
    const lit = smoother(action);
    const at = { x: monthX(peak.month) - ART / 2, y: ROAD_LEVEL };
    return [
      ...ranges,
      { kind: 'pixels', ...at, colour: ROCK.face, alpha: shown, pixels: mountain(peak.month, PEAK.height, true) },
      { kind: 'pixels', ...at, colour: HOT, alpha: lit, pixels: rimLight(towardsSun(peak)) },
      { kind: 'pixels', ...at, colour: ORANGE, alpha: shown, pixels: walkedPath(peak.month, action) },
      ...letters,
      ...countMarks(monthlyMerges, heights, peak, shown),
      ...summitMarks(peak, lit),
    ];
  };

export const climbStage = ({ monthlyMerges }: Pick<StoryFigures, 'monthlyMerges'>): FrameStage => {
  const peak = peakOf(monthlyMerges);
  return {
    label: peak
      ? `Twelve mountains, one per month, the tallest ${MONTHS[peak.month]} with the sun rising behind it`
      : 'Twelve low hills, one per month',
    side: 'left',
    road: ROAD_LEVEL,
    backdrop: 'stars',
    ...(peak ? { key: { y: KEY_Y, lines: ['Height = changes per month'] }, scenery: sunrise(peak) } : {}),
    marks: rangeMarks(monthlyMerges, peak),
  };
};
