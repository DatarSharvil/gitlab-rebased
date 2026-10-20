import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { axisTooltip, chartColors, chartTheme, contrastRatio, lineTrend, readableOn } from './charts';

const require = createRequire(import.meta.url);

const injection = '<img src=x onerror=alert(1)>';
const escaped = '&lt;img src=x onerror=alert(1)&gt;';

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

describe('lineTrend', () => {
  const series = [{ name: 'Authored', color: '#108548', data: [3, 5] }];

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
});

describe('chartColors', () => {
  it('reads each role from its GitLab token, trimmed of the space a custom property keeps', () => {
    const values: Record<string, string> = {
      '--gl-chart-axis-text-color': ' #737278',
      '--gl-chart-axis-line-color': ' #dcdcde',
    };
    const colors = chartColors({ getPropertyValue: (token) => values[token] ?? '' });
    expect(colors.axisText).toBe('#737278');
    expect(colors.axisLine).toBe('#dcdcde');
    expect(colors.text).toBe('');
  });
});

describe('chartTheme', () => {
  const colors = chartColors({ getPropertyValue: (token) => token });

  it('draws every axis type’s line, ticks and gridlines in the axis line color, with no split areas', () => {
    const theme = chartTheme(colors);
    for (const axis of [theme.categoryAxis, theme.valueAxis, theme.timeAxis, theme.logAxis]) {
      expect(axis.axisLine.lineStyle.color).toBe('--gl-chart-axis-line-color');
      expect(axis.axisTick.lineStyle.color).toBe('--gl-chart-axis-line-color');
      expect(axis.splitLine.lineStyle.color).toEqual(['--gl-chart-axis-line-color']);
      expect(axis.splitArea.show).toBe(false);
    }
  });

  it('fills the zoom slider and colors its handles from the chart zoom tokens', () => {
    const { dataZoom } = chartTheme(colors);
    expect(dataZoom.fillerColor).toBe('--gl-chart-zoom-filler-color');
    expect(dataZoom.handleStyle.color).toBe('--gl-chart-zoom-handle-color');
  });
});

describe('chartColors palette roles', () => {
  const colors = chartColors({ getPropertyValue: (token) => token });

  it('draws assigned, authored and reviewed in blue, green and purple', () => {
    expect(colors.series).toEqual({
      assigned: '--gl-color-blue-500',
      authored: '--gl-color-green-500',
      reviewed: '--gl-color-purple-500',
    });
  });

  it('draws additions in the success status color and deletions in the danger one, as the progress bars do', () => {
    expect(colors.change).toEqual({
      additions: '--gl-status-success-icon-color',
      deletions: '--gl-status-danger-icon-color',
    });
  });

  it('shades contributions as GitLab’s contribution calendar does, from an empty cell up through orange', () => {
    expect(colors.contribution).toEqual([
      '--gl-color-neutral-50',
      '--gl-color-orange-200',
      '--gl-color-orange-400',
      '--gl-color-orange-600',
      '--gl-color-orange-800',
    ]);
  });

  it('takes every hue at 500 before any at 700', () => {
    expect(colors.categorical.map(({ fill }) => fill)).toEqual([
      '--gl-color-blue-500',
      '--gl-color-green-500',
      '--gl-color-purple-500',
      '--gl-color-orange-500',
      '--gl-color-red-500',
      '--gl-color-blue-700',
      '--gl-color-green-700',
      '--gl-color-purple-700',
      '--gl-color-orange-700',
      '--gl-color-red-700',
    ]);
  });

  it('names each hue’s middle step, for a chart whose series are kinds rather than ranks', () => {
    expect(colors.hue).toEqual({
      blue: '--gl-color-blue-500',
      green: '--gl-color-green-500',
      purple: '--gl-color-purple-500',
      orange: '--gl-color-orange-500',
      red: '--gl-color-red-500',
    });
  });

  it('runs each sequential scale from the step nearest a light background to the one furthest from it', () => {
    expect(colors.sequential.orange).toEqual([
      '--gl-color-orange-100',
      '--gl-color-orange-300',
      '--gl-color-orange-500',
      '--gl-color-orange-700',
      '--gl-color-orange-900',
    ]);
    expect(colors.step.blue[700]).toBe('--gl-color-blue-700');
  });

  it('shades contributions on a dark background from a dark empty cell up to orange 200', () => {
    const dark = chartColors({
      getPropertyValue: (token) => (token === '--gl-background-color-default' ? '#18171d' : token),
    });
    expect(dark.contribution).toEqual([
      '--gl-color-neutral-900',
      '--gl-color-orange-800',
      '--gl-color-orange-600',
      '--gl-color-orange-400',
      '--gl-color-orange-200',
    ]);
  });

  it('reverses each sequential scale on a dark background, so step 100 still sits nearest it', () => {
    const dark = chartColors({
      getPropertyValue: (token) => (token === '--gl-background-color-default' ? '#18171d' : token),
    });
    expect(dark.sequential.orange).toEqual([
      '--gl-color-orange-900',
      '--gl-color-orange-700',
      '--gl-color-orange-500',
      '--gl-color-orange-300',
      '--gl-color-orange-100',
    ]);
    expect(dark.step.blue[300]).toBe('--gl-color-blue-700');
  });

  it('trims the resolved palette values as it does the chart tokens', () => {
    const trimmed = chartColors({ getPropertyValue: (token) => (token === '--gl-color-blue-500' ? ' #1f73ca' : '') });
    expect(trimmed.series.assigned).toBe('#1f73ca');
  });
});

describe('contrastRatio', () => {
  it('measures black on white at 21:1 and a color on itself at 1:1, whichever comes first', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21);
    expect(contrastRatio('#617ae2', '#617ae2')).toBeCloseTo(1);
  });

  it('reads the three-digit shorthand a token may be written in', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21);
  });
});

describe('readableOn', () => {
  it('labels a dark fill in the light color and a light fill in the dark one', () => {
    expect(readableOn('#303470', '#ffffff', '#18171d')).toBe('#ffffff');
    expect(readableOn('#d2dcff', '#ffffff', '#18171d')).toBe('#18171d');
  });
});

describe('categorical labels against GitLab’s own token values', () => {
  const declared = (file: string) =>
    Object.fromEntries(
      [
        ...readFileSync(require.resolve(`@gitlab/ui/src/tokens/build/css/${file}`), 'utf8').matchAll(
          /(--[\w-]+):\s*(#[0-9a-f]{3,6});/gi,
        ),
      ].map(([, name, value]) => [name, value]),
    );
  const light = declared('tokens.css');
  const themes = { light, dark: { ...light, ...declared('tokens.dark.css') } };

  for (const [theme, values] of Object.entries(themes)) {
    it(`labels every categorical fill at 4.5:1 or better in the ${theme} theme`, () => {
      const { categorical } = chartColors({ getPropertyValue: (token) => values[token] ?? '' });
      for (const { fill, label } of categorical) expect(contrastRatio(fill, label)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
