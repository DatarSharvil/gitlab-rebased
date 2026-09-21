import { describe, expect, it } from 'vitest';
import { axisTooltip, foreground } from './charts';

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

describe('foreground', () => {
  it('gives every role a colour per theme, and no role the same colour twice', () => {
    for (const role of ['chrome', 'network', 'insight'] as const) {
      expect(foreground(role, false), role).not.toBe(foreground(role, true));
    }
  });
});
