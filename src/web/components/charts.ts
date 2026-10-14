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
} as const;

export type ChartColors = Record<keyof typeof TOKENS, string>;

export const chartColors = (styles: Pick<CSSStyleDeclaration, 'getPropertyValue'>): ChartColors =>
  Object.fromEntries(
    Object.entries(TOKENS).map(([role, token]) => [role, styles.getPropertyValue(token).trim()]),
  ) as ChartColors;

type AreaSeriesOptions = {
  name: string;
  color: string;
  data: LineSeriesOption['data'];
  fade: [string, string];
  showLabel: boolean;
  labelColor: string;
  labelFormatter?: (params: { value: unknown }) => string;
};

export const gradientAreaSeries = ({
  name,
  color,
  data,
  fade,
  showLabel,
  labelColor,
  labelFormatter,
}: AreaSeriesOptions): LineSeriesOption => ({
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
  label: {
    show: showLabel,
    fontSize: 10,
    color: labelColor,
    ...(labelFormatter ? { formatter: labelFormatter } : {}),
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
