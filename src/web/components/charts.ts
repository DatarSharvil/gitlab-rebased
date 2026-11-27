import type { EChartsOption } from 'echarts';
import type { LineSeriesOption } from 'echarts/charts';
import { format } from 'echarts/core';
import { html } from './tooltip';

// Ramps, surfaces, dither and chrome copied from https://builder-brand-b951d9.gitlab.io/chart-gallery/
const RAMPS = {
  orange: [
    '#fdf0d5',
    '#fada9c',
    '#f7b951',
    '#fb8017',
    '#e95f21',
    '#c74816',
    '#b34013',
    '#9e3811',
    '#7d2d0e',
    '#5d220d',
    '#461807',
  ],
  red: [
    '#feeef0',
    '#ffd3d7',
    '#ffafb8',
    '#fc7988',
    '#f15168',
    '#de1d4b',
    '#c52042',
    '#ac203a',
    '#891c2f',
    '#641925',
    '#48151d',
  ],
  purple: [
    '#f4f0fc',
    '#e1daf7',
    '#c9beef',
    '#a997e1',
    '#927cd7',
    '#7862c8',
    '#6a54c0',
    '#5b46b8',
    '#483698',
    '#362676',
    '#291a5c',
  ],
  blue: [
    '#e8f2fd',
    '#c8e0f9',
    '#9dc8f2',
    '#64a7e9',
    '#3f8edd',
    '#1f73ca',
    '#2566b5',
    '#27599f',
    '#254581',
    '#1f3166',
    '#1d2153',
  ],
  green: [
    '#e6f5ea',
    '#bee6d0',
    '#84d4b6',
    '#35b597',
    '#129c84',
    '#0d8070',
    '#0c7265',
    '#0b645a',
    '#075048',
    '#003c36',
    '#002c26',
  ],
} as const;

export type Hue = keyof typeof RAMPS;

const ORDER: Hue[] = ['orange', 'purple', 'blue', 'green', 'red'];

export type Surface = 'dark' | 'light';

const SURFACES = {
  dark: {
    surface: '#18171d',
    card: '#0c0b10',
    border: '#3a383d',
    text: '#dcdbd9',
    muted: '#8a8888',
    split: 'rgba(220,219,217,0.12)',
    tooltipBg: '#28272d',
  },
  light: {
    surface: '#f7f7f5',
    card: '#ffffff',
    border: '#dcdbd9',
    text: '#28272d',
    muted: '#646163',
    split: 'rgba(24,23,29,0.10)',
    tooltipBg: '#ffffff',
  },
} as const satisfies Record<Surface, Record<string, string>>;

const STEP: Record<Surface, number> = { dark: 3, light: 5 };

const ROLES = { authored: 'orange', reviewed: 'purple', assigned: 'blue' } as const satisfies Record<string, Hue>;
export type Role = keyof typeof ROLES;

const FONT = '"GitLab Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const MATRICES = { bayer8: 8, bayer4: 4 } as const;
type Preset = keyof typeof MATRICES;

export type Tile = { preset: Preset; color: string; density: number; cell: number };

const TEXTURE = { preset: 'bayer8', density: 0.34, cell: 3 } as const;
const DENSITY_OFFSETS = [0, 0.18, -0.14, 0.32, -0.26, 0.1, -0.05, 0.24];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const rounded = (density: number) => Math.round(density * 1000) / 1000;

const BAYER_2 = [
  [0, 2],
  [3, 1],
];

const bayer = (n: number): number[][] => {
  if (n === 2) return BAYER_2;
  const half = n / 2;
  const previous = bayer(half);
  return Array.from({ length: n }, (_, y) =>
    Array.from(
      { length: n },
      (_, x) => previous[y % half][x % half] * 4 + BAYER_2[Math.floor(y / half)][Math.floor(x / half)],
    ),
  );
};

export const inkedCells = ({ preset, density }: Tile): [number, number][] => {
  const n = MATRICES[preset];
  return bayer(n).flatMap((row, y) =>
    row.flatMap((rank, x): [number, number][] => (rank / (n * n) < density ? [[x, y]] : [])),
  );
};

export const tileWidth = ({ preset, cell }: Tile) => MATRICES[preset] * cell;

const tileSize = (markPx?: number): Pick<Tile, 'preset' | 'cell'> => {
  if (!markPx) return { preset: TEXTURE.preset, cell: TEXTURE.cell };
  for (const preset of ['bayer8', 'bayer4'] as const) {
    for (let cell = TEXTURE.cell; cell >= 1; cell--) {
      if (MATRICES[preset] * cell <= markPx / 2) return { preset, cell };
    }
  }
  return { preset: 'bayer4', cell: 1 };
};

type FillOptions = { index?: number; markPx?: number };

export const chartTheme = <Image>(surface: Surface, paint: (tile: Tile) => Image) => {
  const tokens = SURFACES[surface];

  const hue = (name: Hue, shift = 0) => RAMPS[name][clamp(STEP[surface] + shift, 0, 10)];

  const categorical = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const wrap = Math.floor(i / ORDER.length);
      const shift = wrap === 0 ? 0 : wrap % 2 === 1 ? -2 * Math.ceil(wrap / 2) : wrap;
      return hue(ORDER[i % ORDER.length], shift);
    });

  const ramp = (n: number, name: Hue = 'orange') => {
    const [from, to] = surface === 'dark' ? [9, 1] : [1, 9];
    return Array.from({ length: n }, (_, i) => RAMPS[name][Math.round(from + ((to - from) * i) / Math.max(n - 1, 1))]);
  };

  const pattern = (tile: Tile) => ({ image: paint(tile), repeat: 'repeat' as const });

  const seriesFill = (color: string, { index, markPx }: FillOptions = {}) => {
    const offset = index === undefined ? 0 : DENSITY_OFFSETS[index % DENSITY_OFFSETS.length];
    const density = rounded(clamp(TEXTURE.density + offset, 0.06, 0.94));
    return { color: pattern({ ...tileSize(markPx), color, density }), borderColor: color, borderWidth: 1 };
  };

  const valueFill = (
    t: number,
    colors: readonly string[],
    { markPx, floor = 0.25 }: FillOptions & { floor?: number } = {},
  ) => {
    const at = clamp(t, 0, 1);
    const color = colors[Math.round(at * (colors.length - 1))];
    const from = TEXTURE.density * floor;
    return { color: pattern({ ...tileSize(markPx), color, density: rounded(from + (TEXTURE.density - from) * at) }) };
  };

  const axis = {
    axisLine: { lineStyle: { color: tokens.border } },
    axisTick: { lineStyle: { color: tokens.border } },
    axisLabel: { color: tokens.muted, fontSize: 11 },
    nameTextStyle: { color: tokens.muted, fontSize: 11 },
    splitLine: { lineStyle: { color: tokens.split } },
    splitArea: { show: false },
  };
  const categoryAxis = { ...axis, splitLine: { ...axis.splitLine, show: false } };
  const valueAxis = {
    ...axis,
    axisLine: { ...axis.axisLine, show: false },
    axisTick: { ...axis.axisTick, show: false },
  };

  const echarts = {
    color: categorical(ORDER.length),
    backgroundColor: 'transparent',
    textStyle: { color: tokens.text, fontFamily: FONT },
    title: { textStyle: { color: tokens.text } },
    legend: {
      textStyle: { color: tokens.muted, fontSize: 11 },
      inactiveColor: tokens.border,
      itemWidth: 12,
      itemHeight: 8,
      icon: 'roundRect',
    },
    categoryAxis,
    valueAxis,
    timeAxis: categoryAxis,
    logAxis: valueAxis,
    tooltip: {
      backgroundColor: tokens.tooltipBg,
      borderColor: tokens.border,
      textStyle: { color: tokens.text, fontSize: 12 },
      extraCssText: 'box-shadow:0 6px 24px rgba(0,0,0,.28);border-radius:8px',
      axisPointer: { lineStyle: { color: tokens.border }, shadowStyle: { color: tokens.split } },
    },
  };

  return {
    surface,
    tokens,
    hue,
    categorical,
    role: (role: Role) => hue(ROLES[role]),
    ramp,
    seriesFill,
    valueFill,
    echarts,
  };
};

export type ChartTheme = ReturnType<typeof chartTheme<unknown>>;

type AxisTooltipRow = { axisValueLabel?: string; seriesName?: string; value?: unknown };

export const asAxisRows = (params: unknown): AxisTooltipRow[] =>
  (Array.isArray(params) ? params : [params]) as AxisTooltipRow[];

export const axisTooltip = (rows: AxisTooltipRow[], format: (value: unknown) => string): string =>
  html`${rows[0].axisValueLabel ?? ''}` +
  rows.map(({ seriesName, value }) => html`<br />${seriesName ?? ''}: ${format(value)}`).join('');

type TrendLine = { name: string; color: string; data: LineSeriesOption['data'] };

const magnitude = (value: unknown, unit?: string) => {
  const amount = format.addCommas(Math.abs(Number(Array.isArray(value) ? value[1] : value)));
  return unit ? `${amount} ${unit}` : amount;
};

type TrendAxes = { categories?: string[]; axis?: string; valueAxis?: string; rotate?: boolean };

export const trendAxes = ({ categories, axis, valueAxis, rotate = false }: TrendAxes) =>
  ({
    legend: { bottom: 0 },
    grid: {
      left: valueAxis ? 58 : '3%',
      right: '4%',
      bottom: rotate ? 54 : 40,
      top: '8%',
      containLabel: true,
    },
    yAxis: { type: 'value', name: valueAxis, nameLocation: 'middle', nameGap: 48 },
    xAxis: {
      ...(categories ? { type: 'category', data: categories } : { type: 'time' }),
      name: axis,
      nameLocation: 'middle',
      nameGap: rotate ? 76 : 30,
      axisLabel: rotate ? { rotate: 45, width: 110, overflow: 'truncate' } : {},
    },
  }) satisfies EChartsOption;

export const lineTrend = ({
  unit,
  zoom = true,
  series,
  ...axes
}: TrendAxes & {
  unit?: string;
  zoom?: boolean;
  series: TrendLine[];
}): EChartsOption => {
  const frame = trendAxes(axes);
  return {
    ...(zoom ? { dataZoom: [{ type: 'inside' }] } : {}),
    tooltip: {
      trigger: 'axis',
      formatter: (params) => axisTooltip(asAxisRows(params), (value) => magnitude(value, unit)),
    },
    ...frame,
    yAxis: { ...frame.yAxis, axisLabel: { formatter: (value: number) => magnitude(value) } },
    series: series.map(({ name, color, data }) => ({
      name,
      type: 'line',
      smooth: 0.3,
      showSymbol: false,
      color,
      lineStyle: { width: 2 },
      areaStyle: { color, opacity: 0.2 },
      data,
    })),
  };
};
