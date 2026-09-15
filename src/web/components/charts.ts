import type { LineSeriesOption } from 'echarts/charts';
import { html } from './tooltip';

type AreaSeriesOptions = {
  name: string;
  colour: string;
  data: LineSeriesOption['data'];
  fade: [string, string];
  showLabel: boolean;
  labelColour: string;
  labelFormatter?: (params: { value: unknown }) => string;
};

export const gradientAreaSeries = ({
  name,
  colour,
  data,
  fade,
  showLabel,
  labelColour,
  labelFormatter,
}: AreaSeriesOptions): LineSeriesOption => ({
  name,
  type: 'line' as const,
  smooth: true,
  showSymbol: false,
  lineStyle: { width: 2, color: colour },
  itemStyle: { color: colour },
  areaStyle: {
    color: {
      type: 'linear' as const,
      x: 0,
      y: 0,
      x2: 0,
      y2: 1,
      colorStops: [
        { offset: 0, color: `${colour}${fade[0]}` },
        { offset: 1, color: `${colour}${fade[1]}` },
      ],
    },
  },
  label: {
    show: showLabel,
    fontSize: 10,
    color: labelColour,
    ...(labelFormatter ? { formatter: labelFormatter } : {}),
  },
  data,
});

export const categoryAxis = ({
  data,
  name,
  rotate,
  colour,
}: {
  data: string[];
  name: string;
  rotate: boolean;
  colour: string;
}) => ({
  type: 'category' as const,
  data,
  name,
  nameLocation: 'middle' as const,
  nameGap: rotate ? 76 : 30,
  // containLabel grows the grid until labels fit, so a name rotated 45 degrees would outgrow the chart uncapped.
  axisLabel: { color: colour, ...(rotate ? { rotate: 45, width: 110, overflow: 'truncate' as const } : {}) },
});

export const tooltipShell = (isDark: boolean) => ({
  backgroundColor: isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
  // echarts draws a 1px grey border by default, which reads as a seam against the translucent fill.
  borderColor: 'transparent',
  textStyle: { color: isDark ? '#e5e5e5' : '#1f2937' },
});

export const toolbox = ({
  colour,
  zoomAxis,
  saveAsImage = true,
}: {
  colour: string;
  zoomAxis?: 'x' | 'y';
  saveAsImage?: boolean;
}) => ({
  feature: {
    // echarts names the axis a zoom box may *not* move on, hence the swap; only restore undoes a drawn box.
    ...(zoomAxis ? { dataZoom: { [zoomAxis === 'x' ? 'yAxisIndex' : 'xAxisIndex']: 'none' }, restore: {} } : {}),
    ...(saveAsImage ? { saveAsImage: {} } : {}),
  },
  iconStyle: { borderColor: colour },
});

export const legend = ({
  colour,
  place = 'bottom',
  series,
  fontSize,
  scroll = false,
}: {
  colour: string;
  place?: 'bottom' | 'top-left';
  series?: string[];
  fontSize?: number;
  scroll?: boolean;
}) => ({
  ...(place === 'bottom' ? { bottom: 0 } : { top: 0, left: 0 }),
  ...(series ? { data: series } : {}),
  ...(scroll ? { type: 'scroll' as const } : {}),
  textStyle: { color: colour, ...(fontSize ? { fontSize } : {}) },
});

const foregrounds = {
  /** Axis labels, legend text and toolbox icons on the trend and analytics charts. */
  chrome: { light: '#1f2937', dark: '#e5e7eb' },
  /** Axis and legend text on the diff chart, a step darker to carry over its dense stacked bars. */
  axis: { light: '#404040', dark: '#d4d4d4' },
  /** Node and axis labels on the collaborator charts, a step lighter so the nodes stay dominant. */
  network: { light: '#475569', dark: '#94a3b8' },
  /** Axis and legend text on the insight cards, lighter again against their tinted panels. */
  insight: { light: '#9ca3af', dark: '#a3a3a3' },
} as const;

export const foreground = (role: keyof typeof foregrounds, isDark: boolean): string =>
  foregrounds[role][isDark ? 'dark' : 'light'];

// echarts types axis tooltip rows as datapoint params, omitting the axisValueLabel it does in fact pass.
export type AxisTooltipRow = { axisValueLabel?: string; seriesName?: string; value?: unknown };

export const asAxisRows = (params: unknown): AxisTooltipRow[] =>
  (Array.isArray(params) ? params : [params]) as AxisTooltipRow[];

export const axisTooltip = (rows: AxisTooltipRow[], format: (value: unknown) => string): string =>
  html`${rows[0].axisValueLabel ?? ''}` +
  rows.map(({ seriesName, value }) => html`<br />${seriesName ?? ''}: ${format(value)}`).join('');
