import type { ChartTheme, Hue } from '../../components/charts';

type Paint = (theme: ChartTheme) => string;

const shade =
  (name: Hue, shift = 0): Paint =>
  ({ hue }) =>
    hue(name, shift);

type SpeedTier = { label: string; score: number; paint: Paint };

/** Fastest first: a median merge time under `below` hours earns the tier. */
export const SPEED_TIERS = [
  { below: 4, label: 'Lightning', score: 95, paint: shade('green') },
  { below: 12, label: 'Fast', score: 80, paint: shade('blue') },
  { below: 24, label: 'Quick', score: 65, paint: shade('purple') },
  { below: 48, label: 'Steady', score: 50, paint: shade('orange', -1) },
  { below: 96, label: 'Moderate', score: 35, paint: shade('orange') },
  { below: Number.POSITIVE_INFINITY, label: 'Thorough', score: 20, paint: shade('red') },
] as const satisfies readonly (SpeedTier & { below: number })[];

const UNRATED: SpeedTier = { label: 'N/A', score: 0, paint: ({ tokens }) => tokens.muted };

const tierOf = (hours: number) => SPEED_TIERS.find((tier) => hours < tier.below) ?? SPEED_TIERS[SPEED_TIERS.length - 1];

export const speedTier = (hours: number): SpeedTier => (hours === 0 ? UNRATED : tierOf(hours));

export const mergeTimeBins = (hours: readonly number[]) =>
  hours.length === 0
    ? []
    : SPEED_TIERS.map((tier) => ({ ...tier, count: hours.filter((time) => tierOf(time) === tier).length }));

/** ECharts' gauge `axisLine` stops, slowest first. */
export const gaugeBands = ({ hue }: ChartTheme): [number, string][] => [
  [0.2, hue('red')],
  [0.4, hue('orange')],
  [0.6, hue('orange', -1)],
  [0.8, hue('blue')],
  [1, hue('green')],
];

export const breakdownColors = ({ hue }: ChartTheme) => ({
  fastest: hue('green'),
  median: hue('blue'),
  average: hue('purple'),
  slowest: hue('orange'),
});
