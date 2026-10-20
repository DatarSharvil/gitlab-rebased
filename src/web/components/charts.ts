import type { LineSeriesOption } from 'echarts/charts';
import { html } from './tooltip';

const TOKENS = {
  text: '--gl-text-color-default',
  link: '--gl-text-color-link',
  axisText: '--gl-chart-axis-text-color',
  axisLine: '--gl-chart-axis-line-color',
  axisPointer: '--gl-chart-axis-pointer-color',
  zoomFiller: '--gl-chart-zoom-filler-color',
  zoomHandle: '--gl-chart-zoom-handle-color',
  icon: '--gl-icon-color-default',
  surface: '--gl-background-color-default',
  strong: '--gl-background-color-strong',
  overlap: '--gl-background-color-overlap',
  border: '--gl-border-color-default',
  neutral: '--gl-color-neutral-400',
  onFill: '--gl-color-neutral-0',
  onFillDark: '--gl-color-neutral-1000',
  onFillShadow: '--gl-color-alpha-dark-40',
  statusBrand: '--gl-status-brand-icon-color',
  statusInfo: '--gl-status-info-icon-color',
  statusSuccess: '--gl-status-success-icon-color',
  statusWarning: '--gl-status-warning-icon-color',
  statusDanger: '--gl-status-danger-icon-color',
  statusNeutral: '--gl-status-neutral-icon-color',
} as const;

const HUES = ['blue', 'green', 'purple', 'orange', 'red'] as const;
export type Hue = (typeof HUES)[number];

const STEPS = [100, 300, 500, 700, 900] as const;
export type Step = (typeof STEPS)[number];

const palette = (hue: Hue | 'neutral', step: number) => `--gl-color-${hue}-${step}`;

const SERIES = {
  assigned: palette('blue', 500),
  authored: palette('green', 500),
  reviewed: palette('purple', 500),
} as const;

const CHANGE = {
  additions: TOKENS.statusSuccess,
  deletions: TOKENS.statusDanger,
} as const;

/** GitLab's contribution calendar: an empty cell, then orange 200 to 800, reversed on dark. */
const CONTRIBUTION_STEPS = [200, 400, 600, 800] as const;

const CATEGORICAL: [Hue, number][] = [
  ...HUES.map((hue): [Hue, number] => [hue, 500]),
  ...HUES.map((hue): [Hue, number] => [hue, 700]),
];

export type ChartColors = Record<keyof typeof TOKENS, string> & {
  contribution: string[];
  series: Record<keyof typeof SERIES, string>;
  change: Record<keyof typeof CHANGE, string>;
  categorical: { fill: string; label: string }[];
  hue: Record<Hue, string>;
  step: Record<Hue, Record<Step, string>>;
  /** The palette as it is in both themes, for colours that name a thing rather than rank it. */
  palette: Record<Hue, Record<Step, string>>;
  sequential: Record<Hue, string[]>;
};

const channels = (hex: string) => {
  const digits = hex.replace('#', '');
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
  return [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16) / 255);
};

/** WCAG 2's relative luminance. */
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastRatio = (a: string, b: string) => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
};

export const readableOn = (fill: string, light: string, dark: string) =>
  contrastRatio(fill, light) >= contrastRatio(fill, dark) ? light : dark;

const fromEntries = <K extends PropertyKey, V>(entries: [K, V][]) => Object.fromEntries(entries) as Record<K, V>;

export const chartColors = (styles: Pick<CSSStyleDeclaration, 'getPropertyValue'>): ChartColors => {
  const read = (token: string) => styles.getPropertyValue(token).trim();
  const readAll = <K extends string>(tokens: Record<K, string>) =>
    fromEntries(Object.entries<string>(tokens).map(([role, token]) => [role as K, read(token)]));
  const tokens = readAll(TOKENS);
  // The palette doesn’t switch with the theme, so step 100 stays nearest the background by flipping on dark.
  const onDark = luminance(tokens.surface) < 0.5;
  const step = fromEntries(
    HUES.map((hue) => [hue, fromEntries(STEPS.map((s) => [s, read(palette(hue, onDark ? 1000 - s : s))]))]),
  );
  return {
    ...tokens,
    series: readAll(SERIES),
    change: readAll(CHANGE),
    contribution: [
      read(palette('neutral', onDark ? 900 : 50)),
      ...CONTRIBUTION_STEPS.map((s) => read(palette('orange', onDark ? 1000 - s : s))),
    ],
    categorical: CATEGORICAL.map(([hue, s]) => {
      const fill = read(palette(hue, s));
      return { fill, label: readableOn(fill, tokens.onFill, tokens.onFillDark) };
    }),
    hue: fromEntries(HUES.map((hue) => [hue, step[hue][500]])),
    step,
    palette: fromEntries(HUES.map((hue) => [hue, fromEntries(STEPS.map((s) => [s, read(palette(hue, s))]))])),
    sequential: fromEntries(HUES.map((hue) => [hue, STEPS.map((s) => step[hue][s])])),
  };
};

type AreaSeriesOptions = {
  name: string;
  color: string;
  data: LineSeriesOption['data'];
  fade: [string, string];
};

export const gradientAreaSeries = ({ name, color, data, fade }: AreaSeriesOptions): LineSeriesOption => ({
  name,
  type: 'line' as const,
  smooth: true,
  showSymbol: false,
  lineStyle: { width: 2, color: color },
  itemStyle: { color: color },
  areaStyle: {
    color: {
      type: 'linear' as const,
      x: 0,
      y: 0,
      x2: 0,
      y2: 1,
      colorStops: [
        { offset: 0, color: `${color}${fade[0]}` },
        { offset: 1, color: `${color}${fade[1]}` },
      ],
    },
  },
  data,
});

export const categoryAxis = ({
  data,
  name,
  rotate,
  color,
}: {
  data: string[];
  name: string;
  rotate: boolean;
  color: string;
}) => ({
  type: 'category' as const,
  data,
  name,
  nameLocation: 'middle' as const,
  nameGap: rotate ? 76 : 30,
  axisLabel: { color: color, ...(rotate ? { rotate: 45, width: 110, overflow: 'truncate' as const } : {}) },
});

export const tooltipShell = (colors: ChartColors) => ({
  backgroundColor: colors.overlap,
  borderColor: colors.border,
  textStyle: { color: colors.text },
});

const axis = (colors: ChartColors) => ({
  axisLine: { lineStyle: { color: colors.axisLine } },
  axisTick: { lineStyle: { color: colors.axisLine } },
  axisLabel: { color: colors.axisText },
  nameTextStyle: { color: colors.axisText },
  splitLine: { lineStyle: { color: [colors.axisLine] } },
  splitArea: { show: false },
});

/** What ECharts draws around the series when an option leaves it unset, after GitLab's chart theme. */
export const chartTheme = (colors: ChartColors) => ({
  textStyle: { color: colors.text },
  title: { textStyle: { color: colors.text } },
  legend: { textStyle: { color: colors.axisText } },
  categoryAxis: axis(colors),
  valueAxis: axis(colors),
  timeAxis: axis(colors),
  logAxis: axis(colors),
  radar: {
    axisName: { color: colors.axisText },
    axisLine: { lineStyle: { color: colors.axisLine } },
    splitLine: { lineStyle: { color: colors.axisLine } },
    splitArea: { show: false },
  },
  tooltip: {
    ...tooltipShell(colors),
    axisPointer: { lineStyle: { color: colors.axisPointer }, shadowStyle: { color: colors.zoomFiller } },
  },
  toolbox: { iconStyle: { borderColor: colors.icon } },
  dataZoom: {
    borderColor: 'transparent',
    fillerColor: colors.zoomFiller,
    handleStyle: { color: colors.zoomHandle, borderColor: 'transparent' },
    moveHandleStyle: { color: colors.zoomHandle },
    dataBackground: { lineStyle: { color: colors.axisLine }, areaStyle: { color: colors.strong } },
    selectedDataBackground: { lineStyle: { color: colors.axisPointer }, areaStyle: { color: colors.strong } },
    textStyle: { color: colors.axisText },
  },
});

export const toolbox = ({
  color,
  zoomAxis,
  saveAsImage = true,
}: {
  color: string;
  zoomAxis?: 'x' | 'y';
  saveAsImage?: boolean;
}) => ({
  feature: {
    ...(zoomAxis ? { dataZoom: { [zoomAxis === 'x' ? 'yAxisIndex' : 'xAxisIndex']: 'none' }, restore: {} } : {}),
    ...(saveAsImage ? { saveAsImage: {} } : {}),
  },
  iconStyle: { borderColor: color },
});

export const legend = ({
  color,
  place = 'bottom',
  series,
  fontSize,
  scroll = false,
}: {
  color: string;
  place?: 'bottom' | 'top-left';
  series?: string[];
  fontSize?: number;
  scroll?: boolean;
}) => ({
  ...(place === 'bottom' ? { bottom: 0 } : { top: 0, left: 0 }),
  ...(series ? { data: series } : {}),
  ...(scroll ? { type: 'scroll' as const } : {}),
  textStyle: { color: color, ...(fontSize ? { fontSize } : {}) },
});

type AxisTooltipRow = { axisValueLabel?: string; seriesName?: string; value?: unknown };

export const asAxisRows = (params: unknown): AxisTooltipRow[] =>
  (Array.isArray(params) ? params : [params]) as AxisTooltipRow[];

export const axisTooltip = (rows: AxisTooltipRow[], format: (value: unknown) => string): string =>
  html`${rows[0].axisValueLabel ?? ''}` +
  rows.map(({ seriesName, value }) => html`<br />${seriesName ?? ''}: ${format(value)}`).join('');
