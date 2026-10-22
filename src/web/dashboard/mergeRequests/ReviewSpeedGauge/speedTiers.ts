import type { ChartColors, Hue, Step } from '../../../components/charts';

type Paint = (colors: ChartColors) => string;

const shade =
  (hue: Hue, step: Step): Paint =>
  (colors) =>
    colors.palette[hue][step];

type SpeedTier = { label: string; score: number; paint: Paint };

/** Fastest first: a median merge time under `below` hours earns the tier. */
export const SPEED_TIERS = [
  { below: 4, label: 'Lightning', score: 95, paint: shade('green', 500) },
  { below: 12, label: 'Fast', score: 80, paint: shade('blue', 500) },
  { below: 24, label: 'Quick', score: 65, paint: shade('purple', 500) },
  { below: 48, label: 'Steady', score: 50, paint: shade('orange', 300) },
  { below: 96, label: 'Moderate', score: 35, paint: shade('orange', 500) },
  { below: Number.POSITIVE_INFINITY, label: 'Thorough', score: 20, paint: shade('red', 500) },
] as const satisfies readonly (SpeedTier & { below: number })[];

const UNRATED: SpeedTier = { label: 'N/A', score: 0, paint: (colors) => colors.statusNeutral };

export const speedTier = (hours: number): SpeedTier =>
  hours === 0 ? UNRATED : (SPEED_TIERS.find((tier) => hours < tier.below) ?? SPEED_TIERS[SPEED_TIERS.length - 1]);

/** ECharts' gauge `axisLine` stops, slowest first. */
export const gaugeBands = (colors: ChartColors): [number, string][] => [
  [0.2, shade('red', 500)(colors)],
  [0.4, shade('orange', 500)(colors)],
  [0.6, shade('orange', 300)(colors)],
  [0.8, shade('blue', 500)(colors)],
  [1, shade('green', 500)(colors)],
];

export const breakdownColors = (colors: ChartColors) => ({
  fastest: shade('green', 500)(colors),
  median: shade('blue', 500)(colors),
  average: shade('purple', 500)(colors),
  slowest: shade('orange', 500)(colors),
});
