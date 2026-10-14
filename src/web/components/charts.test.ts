import { describe, expect, it } from 'vitest';
import { axisTooltip, chartColors, chartTheme } from './charts';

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
