import { describe, expect, it } from 'vitest';
import {
  asAxisRows,
  axisTooltip,
  categoryAxis,
  foreground,
  gradientAreaSeries,
  legend,
  toolbox,
  tooltipShell,
} from './charts';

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

describe('tooltipShell', () => {
  it('draws a light box with dark text against a light page', () => {
    expect(tooltipShell(false)).toStrictEqual({
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: 'transparent',
      textStyle: { color: '#1f2937' },
    });
  });

  it('draws a dark box with light text against a dark page', () => {
    expect(tooltipShell(true)).toStrictEqual({
      backgroundColor: 'rgba(23, 23, 23, 0.95)',
      borderColor: 'transparent',
      textStyle: { color: '#e5e5e5' },
    });
  });

  // echarts draws a 1px grey border unless told otherwise, and it reads as a seam against the
  // translucent fill.
  it('suppresses the border echarts would otherwise draw, in both themes', () => {
    expect(tooltipShell(false).borderColor).toBe('transparent');
    expect(tooltipShell(true).borderColor).toBe('transparent');
  });
});

describe('toolbox', () => {
  it('draws the icons in the colour the rest of the chrome uses', () => {
    expect(toolbox({ colour: '#1f2937' }).iconStyle).toStrictEqual({ borderColor: '#1f2937' });
  });

  // echarts names the axis a zoom box may *not* move on, so the option reads as the opposite of
  // what the chart wants; the adapter takes the axis that does zoom and inverts it here.
  it('names the other axis as the one a zoom box may not move on', () => {
    expect(toolbox({ colour: '#000', zoomAxis: 'x' }).feature).toMatchObject({ dataZoom: { yAxisIndex: 'none' } });
    expect(toolbox({ colour: '#000', zoomAxis: 'y' }).feature).toMatchObject({ dataZoom: { xAxisIndex: 'none' } });
  });

  // Nothing else undoes a drawn zoom box, so a toolbox offering one without restore is a trap.
  it('pairs restore with every zoom it offers', () => {
    expect(toolbox({ colour: '#000', zoomAxis: 'x' }).feature).toHaveProperty('restore');
  });

  it('offers neither zoom nor restore to a chart that does not zoom', () => {
    expect(toolbox({ colour: '#000' }).feature).toStrictEqual({ saveAsImage: {} });
  });

  it('drops the download icon for a chart that does not offer one', () => {
    expect(toolbox({ colour: '#000', zoomAxis: 'x', saveAsImage: false }).feature).not.toHaveProperty('saveAsImage');
  });
});

describe('legend', () => {
  it('sits under the plot unless the chart says otherwise', () => {
    expect(legend({ colour: '#000' })).toStrictEqual({ bottom: 0, textStyle: { color: '#000' } });
  });

  it('sits above the plot for a chart that reads top-down', () => {
    expect(legend({ colour: '#000', place: 'top-left' })).toStrictEqual({
      top: 0,
      left: 0,
      textStyle: { color: '#000' },
    });
  });

  // A legend given both would be positioned twice, and echarts resolves that silently.
  it('never carries both placements at once', () => {
    expect(legend({ colour: '#000', place: 'top-left' })).not.toHaveProperty('bottom');
    expect(legend({ colour: '#000' })).not.toHaveProperty('top');
  });

  // A chart whose series array is built conditionally still wants a fixed reading order.
  it('pins the series order when the chart supplies one', () => {
    expect(legend({ colour: '#000', series: ['MRs Merged', 'Issues Closed'] })).toMatchObject({
      data: ['MRs Merged', 'Issues Closed'],
    });
  });

  it('leaves the series order to echarts when the chart supplies none', () => {
    expect(legend({ colour: '#000' })).not.toHaveProperty('data');
  });

  it('shrinks and scrolls for a legend with more entries than fit', () => {
    expect(legend({ colour: '#000', fontSize: 10, scroll: true })).toMatchObject({
      type: 'scroll',
      textStyle: { color: '#000', fontSize: 10 },
    });
  });

  it('leaves the font size to echarts when the chart supplies none', () => {
    expect(legend({ colour: '#000' }).textStyle).not.toHaveProperty('fontSize');
  });
});

describe('foreground', () => {
  // A role whose two themes agreed would be legible in one of them and all but invisible in the
  // other, which is the whole reason the pairs exist.
  it('gives every role a colour per theme, and no role the same colour twice', () => {
    for (const role of ['chrome', 'network', 'insight'] as const) {
      expect(foreground(role, false), role).not.toBe(foreground(role, true));
    }
  });

  it('keeps the roles apart, so a chart cannot pick one and get another', () => {
    const light = [foreground('chrome', false), foreground('network', false), foreground('insight', false)];

    expect(new Set(light).size).toBe(light.length);
  });
});
