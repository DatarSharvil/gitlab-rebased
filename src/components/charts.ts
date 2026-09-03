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
