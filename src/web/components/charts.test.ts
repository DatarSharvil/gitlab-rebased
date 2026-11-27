import { describe, expect, it } from 'vitest';
import { axisTooltip, chartTheme, inkedCells, lineTrend, type Tile, tileWidth, trendAxes } from './charts';

const injection = '<img src=x onerror=alert(1)>';
const escaped = '&lt;img src=x onerror=alert(1)&gt;';

const tileOf = (tile: Tile) => tile;
const dark = chartTheme('dark', tileOf);
const light = chartTheme('light', tileOf);

describe('axisTooltip', () => {
  const format = (value: unknown) => `${value} days`;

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

describe('trendAxes', () => {
  it('turns long category labels and leaves room below them for the axis name', () => {
    const { xAxis, grid } = trendAxes({ categories: ['17.6'], axis: 'Milestone', rotate: true });
    expect(xAxis).toMatchObject({ axisLabel: { rotate: 45, overflow: 'truncate' }, nameGap: 76 });
    expect(grid.bottom).toBe(54);
  });

  it('leaves room beside the value axis for its name', () => {
    expect(trendAxes({ valueAxis: 'Lines' }).grid.left).toBe(58);
  });
});

describe('lineTrend', () => {
  const series = [{ name: 'Authored', color: '#c74816', data: [3, 5] }];

  it('states each point in the tooltip as a magnitude in the unit, a dated point too', () => {
    const { tooltip } = lineTrend({ series, unit: 'lines' });
    const format = (tooltip as { formatter: (params: unknown) => string }).formatter;
    expect(
      format([
        { axisValueLabel: '17.6', seriesName: 'Additions', value: 1200 },
        { axisValueLabel: '17.6', seriesName: 'Deletions', value: ['2026-01-05', -40] },
      ]),
    ).toBe('17.6<br />Additions: 1,200 lines<br />Deletions: 40 lines');
  });

  it('zooms by dragging or scrolling inside the chart, with no toolbox and no slider', () => {
    const option = lineTrend({ series });
    expect(option.toolbox).toBeUndefined();
    expect(option.dataZoom).toEqual([{ type: 'inside' }]);
  });

  it('offers no zoom at all to a trend that asks for none', () => {
    expect(lineTrend({ series, zoom: false }).dataZoom).toBeUndefined();
  });

  it('draws a lightly smoothed solid line over a flat, faint area in the series colour', () => {
    const [line] = lineTrend({ series }).series as Record<string, unknown>[];
    expect(line).toMatchObject({
      type: 'line',
      smooth: 0.3,
      color: '#c74816',
      areaStyle: { color: '#c74816', opacity: 0.2 },
    });
  });
});

describe('chartTheme categorical', () => {
  it('takes orange, purple, blue, green and red at step 300 on the dark surface', () => {
    expect(dark.categorical(5)).toEqual(['#fb8017', '#a997e1', '#64a7e9', '#35b597', '#fc7988']);
  });

  it('takes the same hues at step 500 on the light surface', () => {
    expect(light.categorical(5)).toEqual(['#c74816', '#7862c8', '#1f73ca', '#0d8070', '#de1d4b']);
  });

  it('gives fewer series the first hues in order', () => {
    expect(dark.categorical(2)).toEqual(['#fb8017', '#a997e1']);
  });

  it('walks two steps lighter past five series, then two steps darker past ten', () => {
    expect(dark.categorical(11).slice(5)).toEqual(['#fada9c', '#e1daf7', '#c8e0f9', '#bee6d0', '#ffd3d7', '#c74816']);
    expect(light.categorical(7).slice(5)).toEqual(['#fb8017', '#a997e1']);
  });
});

describe('chartTheme role', () => {
  it('draws authored in orange, reviewed in purple and assigned in blue, at the surface’s step', () => {
    expect([dark.role('authored'), dark.role('reviewed'), dark.role('assigned')]).toEqual([
      '#fb8017',
      '#a997e1',
      '#64a7e9',
    ]);
    expect([light.role('authored'), light.role('reviewed'), light.role('assigned')]).toEqual([
      '#c74816',
      '#7862c8',
      '#1f73ca',
    ]);
  });
});

describe('chartTheme tokens', () => {
  it('gives the card the tile’s surface, so a cell edged in it meets the card it sits on', () => {
    expect([dark.tokens.card, light.tokens.card]).toEqual(['#0c0b10', '#ffffff']);
  });
});

describe('chartTheme ramp', () => {
  it('runs orange from its lightest end on the light surface, so the quiet end sits nearest it', () => {
    expect(light.ramp(3)).toEqual(['#fada9c', '#c74816', '#5d220d']);
  });

  it('runs orange from its darkest end on the dark surface, so the loud end sits furthest from it', () => {
    expect(dark.ramp(3)).toEqual(['#5d220d', '#c74816', '#fada9c']);
  });

  it('runs another hue the same way when asked', () => {
    expect(dark.ramp(2, 'blue')).toEqual(['#1f3166', '#c8e0f9']);
  });
});

describe('chartTheme seriesFill and valueFill', () => {
  it('textures a mark with the colour in an 8×8 Bayer weave at 0.34, 3px cells, edged in the colour', () => {
    expect(dark.seriesFill('#fb8017')).toEqual({
      color: { image: { preset: 'bayer8', color: '#fb8017', density: 0.34, cell: 3 }, repeat: 'repeat' },
      borderColor: '#fb8017',
      borderWidth: 1,
    });
  });

  it('varies the density by series, so texture tells series apart on its own', () => {
    const density = (index: number) => (dark.seriesFill('#fb8017', { index }).color.image as Tile).density;
    expect([0, 1, 2, 3, 4].map(density)).toEqual([0.34, 0.52, 0.2, 0.66, 0.08]);
  });

  it('shrinks the weave until it repeats twice inside a small mark', () => {
    expect((dark.seriesFill('#fb8017', { markPx: 20 }).color.image as Tile).cell).toBe(1);
    expect(dark.seriesFill('#fb8017', { markPx: 12 }).color.image).toMatchObject({ preset: 'bayer4', cell: 1 });
  });

  it('textures a value mark denser and in a louder colour the higher its value', () => {
    const ramp = ['#5d220d', '#c74816', '#fada9c'];
    const quiet = dark.valueFill(0, ramp).color.image as Tile;
    const loud = dark.valueFill(1, ramp).color.image as Tile;
    expect(quiet).toMatchObject({ color: '#5d220d', density: 0.085 });
    expect(loud).toMatchObject({ color: '#fada9c', density: 0.34 });
    expect((dark.valueFill(0.5, ramp).color.image as Tile).density).toBeCloseTo(0.2125);
  });
});

describe('tileWidth', () => {
  it('makes a tile one repeat of its weave wide', () => {
    expect(tileWidth({ preset: 'bayer8', color: '#fb8017', density: 0.34, cell: 3 })).toBe(24);
    expect(tileWidth({ preset: 'bayer4', color: '#fb8017', density: 0.34, cell: 1 })).toBe(4);
  });
});

describe('inkedCells', () => {
  it('inks the share of a tile’s cells its density asks for', () => {
    expect(inkedCells({ preset: 'bayer8', color: '#fb8017', density: 0.34, cell: 3 })).toHaveLength(22);
    expect(inkedCells({ preset: 'bayer4', color: '#fb8017', density: 0.5, cell: 1 })).toHaveLength(8);
  });

  it('spreads a half-inked 2×2 corner of the weave as a checker', () => {
    const cells = inkedCells({ preset: 'bayer4', color: '#fb8017', density: 0.5, cell: 1 });
    expect(cells.filter(([x, y]) => x < 2 && y < 2)).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });
});

describe('chartTheme chrome', () => {
  it('frames a chart on the dark surface in muted 11px labels, faint gridlines and a dark tooltip', () => {
    const { echarts } = dark;
    expect(echarts.textStyle.color).toBe('#dcdbd9');
    expect(echarts.valueAxis.axisLabel).toMatchObject({ color: '#8a8888', fontSize: 11 });
    expect(echarts.valueAxis.splitLine.lineStyle.color).toBe('rgba(220,219,217,0.12)');
    expect(echarts.categoryAxis.axisLine.lineStyle.color).toBe('#3a383d');
    expect(echarts.legend.textStyle).toEqual({ color: '#8a8888', fontSize: 11 });
    expect(echarts.tooltip).toMatchObject({ backgroundColor: '#28272d', borderColor: '#3a383d' });
  });

  it('frames a chart on the light surface in its own values', () => {
    const { echarts } = light;
    expect(echarts.textStyle.color).toBe('#28272d');
    expect(echarts.valueAxis.axisLabel.color).toBe('#646163');
    expect(echarts.valueAxis.splitLine.lineStyle.color).toBe('rgba(24,23,29,0.10)');
    expect(echarts.tooltip).toMatchObject({ backgroundColor: '#ffffff', borderColor: '#dcdbd9' });
  });

  it('draws no gridlines along a category axis and no line or ticks along a value axis', () => {
    expect(dark.echarts.categoryAxis.splitLine.show).toBe(false);
    expect(dark.echarts.valueAxis.axisLine.show).toBe(false);
    expect(dark.echarts.valueAxis.axisTick.show).toBe(false);
  });

  it('colours unnamed series in the categorical order', () => {
    expect(light.echarts.color).toEqual(light.categorical(5));
  });

  it('rounds the tooltip and sets every chart in GitLab Sans', () => {
    expect(dark.echarts.tooltip.extraCssText).toContain('border-radius:8px');
    expect(dark.echarts.textStyle.fontFamily).toMatch(/^"GitLab Sans"/);
  });
});
