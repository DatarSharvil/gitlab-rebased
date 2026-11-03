import type { ChartColors, Hue, Step } from '../../components/charts';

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
export const gaugeBands = ({ palette }: ChartColors): [number, string][] => [
  [0.2, palette.red[500]],
  [0.4, palette.orange[500]],
  [0.6, palette.orange[300]],
  [0.8, palette.blue[500]],
  [1, palette.green[500]],
];

export const breakdownColors = ({ palette }: ChartColors) => ({
  fastest: palette.green[500],
  median: palette.blue[500],
  average: palette.purple[500],
  slowest: palette.orange[500],
});
