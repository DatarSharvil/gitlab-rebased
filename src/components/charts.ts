import type { LineSeriesOption } from 'echarts/charts';
import { html } from './tooltip';

type AreaSeriesOptions = {
  name: string;
  colour: string;
  data: LineSeriesOption['data'];
  /** Hex alpha suffixes for the top and bottom of the fill; each chart keeps its own pair. */
  fade: [string, string];
  showLabel: boolean;
  labelColour: string;
  labelFormatter?: (params: { value: unknown }) => string;
};

/** A smooth line with a vertical fade beneath it, drawn the same way by all three trend charts. */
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

/**
 * A category axis. `containLabel` grows the grid until the labels fit, and a long name rotated 45°
 * is taller than the chart, so a rotated axis caps its labels.
 */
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
  axisLabel: { color: colour, ...(rotate ? { rotate: 45, width: 110, overflow: 'truncate' as const } : {}) },
});

/**
 * The tooltip container echarts draws behind a formatter's markup. A chart that spells this itself
 * drifts from its neighbours the moment one of the four values is edited, and the drift only shows
 * on hover, where no test looks. The cycle-time panel is the one chart that does not use this: its
 * tooltip is markup with a Tailwind shell of its own, and it suppresses this one behind it.
 */
export const tooltipShell = (isDark: boolean) => ({
  backgroundColor: isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
  // echarts draws a 1px grey border by default, which reads as a seam against the translucent fill.
  borderColor: 'transparent',
  textStyle: { color: isDark ? '#e5e5e5' : '#1f2937' },
});

/**
 * The icon row above a chart. `zoomAxis` is the axis a drag-drawn zoom box moves on — echarts
 * states that as the axis it may *not* move on, so the two are swapped here rather than at each
 * call site. Restore comes with every zoom, because nothing else undoes a box the user has drawn.
 */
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
    ...(zoomAxis ? { dataZoom: { [zoomAxis === 'x' ? 'yAxisIndex' : 'xAxisIndex']: 'none' }, restore: {} } : {}),
    ...(saveAsImage ? { saveAsImage: {} } : {}),
  },
  iconStyle: { borderColor: colour },
});

/**
 * The series key. Two placements are in use — under the plot, and above its top-left corner — and
 * carrying both at once positions the legend twice, which echarts resolves without complaint.
 */
export const legend = ({
  colour,
  place = 'bottom',
  series,
  fontSize,
  scroll = false,
}: {
  colour: string;
  place?: 'bottom' | 'top-left';
  /** The entries, in reading order, for a chart whose series array is built conditionally. */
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

/** The foreground a chart draws its chrome in. Each role reads against a different background. */
export const foreground = (role: keyof typeof foregrounds, isDark: boolean): string =>
  foregrounds[role][isDark ? 'dark' : 'light'];

// echarts types an axis tooltip's rows as datapoint params, which omit the axis label it does in
// fact pass, so the rows are read through the shape actually used.
export type AxisTooltipRow = { axisValueLabel?: string; seriesName?: string; value?: unknown };

/** echarts hands an axis tooltip either one row or many; the charts always want many. */
export const asAxisRows = (params: unknown): AxisTooltipRow[] =>
  (Array.isArray(params) ? params : [params]) as AxisTooltipRow[];

/** The axis value, then one line per series, every interpolation through the escaping tag. */
export const axisTooltip = (rows: AxisTooltipRow[], format: (value: unknown) => string): string =>
  html`${rows[0].axisValueLabel ?? ''}` +
  rows.map(({ seriesName, value }) => html`<br />${seriesName ?? ''}: ${format(value)}`).join('');
