import { describe, expect, it } from 'vitest';
import { asAxisRows, axisTooltip, categoryAxis, gradientAreaSeries } from './charts';

const injection = '<img src=x onerror=alert(1)>';
const escaped = '&lt;img src=x onerror=alert(1)&gt;';

describe('gradientAreaSeries', () => {
  const options = {
    name: 'Issues',
    colour: '#6666c4',
    data: [1, 2, 3],
    fade: ['b3', '4d'] as [string, string],
    showLabel: true,
    labelColour: '#ffffff',
  };

  it('fades one hue down the plot, reading the pair as hex alpha on the line colour', () => {
    expect(gradientAreaSeries(options).areaStyle).toStrictEqual({
      color: {
        type: 'linear',
        x: 0,
        y: 0,
        x2: 0,
        y2: 1,
        colorStops: [
          { offset: 0, color: '#6666c4b3' },
          { offset: 1, color: '#6666c44d' },
        ],
      },
    });
  });

  it('draws a smooth line with no point markers, coloured by the series colour', () => {
    expect(gradientAreaSeries(options)).toMatchObject({
      name: 'Issues',
      type: 'line',
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2, color: '#6666c4' },
      itemStyle: { color: '#6666c4' },
      data: [1, 2, 3],
    });
  });

  it('hides the point labels for a chart that does not want them', () => {
    expect(gradientAreaSeries({ ...options, showLabel: true }).label).toMatchObject({ show: true, color: '#ffffff' });
    expect(gradientAreaSeries({ ...options, showLabel: false }).label).toMatchObject({ show: false });
  });

  // An absent key and a `formatter: undefined` are not the same option to echarts, and the
  // conditional spread that keeps them apart reads like a redundancy worth tidying away.
  it('leaves the formatter key off entirely when the chart passes none', () => {
    expect(gradientAreaSeries(options).label).not.toHaveProperty('formatter');
  });

  it('carries the formatter the chart supplies', () => {
    const labelFormatter = ({ value }: { value: unknown }) => `${value}k`;

    expect(gradientAreaSeries({ ...options, labelFormatter }).label).toMatchObject({ formatter: labelFormatter });
  });
});

describe('categoryAxis', () => {
  const axis = (rotate: boolean) => categoryAxis({ data: ['Jan', 'Feb'], name: 'Month', rotate, colour: '#999999' });

  it('centres the axis name under the categories it labels', () => {
    expect(axis(false)).toMatchObject({
      type: 'category',
      data: ['Jan', 'Feb'],
      name: 'Month',
      nameLocation: 'middle',
    });
  });

  it('leaves a horizontal label uncapped, since it is only as tall as one line of text', () => {
    expect(axis(false).axisLabel).toStrictEqual({ color: '#999999' });
    expect(axis(false).nameGap).toBe(30);
  });

  it('caps a rotated label, so containLabel cannot grow the grid taller than the chart', () => {
    expect(axis(true).axisLabel).toStrictEqual({ color: '#999999', rotate: 45, width: 110, overflow: 'truncate' });
  });

  it('drops the axis name clear of the rotated labels now standing between them', () => {
    expect(axis(true).nameGap).toBe(76);
  });
});

describe('asAxisRows', () => {
  it('wraps the lone row echarts hands a single-series tooltip', () => {
    expect(asAxisRows({ axisValueLabel: 'Jan', seriesName: 'Issues', value: 4 })).toStrictEqual([
      { axisValueLabel: 'Jan', seriesName: 'Issues', value: 4 },
    ]);
  });

  it('keeps the rows of a multi-series tooltip in the order echarts gave them', () => {
    expect(asAxisRows([{ seriesName: 'Issues' }, { seriesName: 'Epics' }])).toStrictEqual([
      { seriesName: 'Issues' },
      { seriesName: 'Epics' },
    ]);
  });
});

describe('axisTooltip', () => {
  const format = (value: unknown) => `${value} days`;

  it('heads the tooltip with the axis value, then gives every series its own line', () => {
    const markup = axisTooltip(
      [
        { axisValueLabel: 'Jan', seriesName: 'Issues', value: 3 },
        { axisValueLabel: 'Jan', seriesName: 'Epics', value: 1 },
      ],
      format,
    );

    expect(markup).toBe('Jan<br />Issues: 3 days<br />Epics: 1 days');
  });

  // A series is named after a project, milestone or branch the user does not control.
  it('escapes a series name rather than emitting it as markup', () => {
    expect(axisTooltip([{ axisValueLabel: 'Jan', seriesName: injection, value: 1 }], format)).toBe(
      `Jan<br />${escaped}: 1 days`,
    );
  });

  it('escapes the axis label and the formatted value too, not only the series name', () => {
    expect(axisTooltip([{ axisValueLabel: injection, value: injection }], String)).toBe(`${escaped}<br />: ${escaped}`);
  });

  it('drops an absent axis label or series name rather than printing the text "undefined"', () => {
    expect(axisTooltip([{ value: 2 }], format)).toBe('<br />: 2 days');
  });
});
