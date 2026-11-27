import { describe, expect, it } from 'vitest';
import { chartTheme } from '../../components/charts';
import { formatHour, hourBars } from './hourBars';

const theme = chartTheme('light', (tile) => tile);

const hourly = Array.from({ length: 24 }, () => 1);

describe('hourBars', () => {
  it.each([
    ['night', 3, '3AM', '#646163'],
    ['morning', 10, '10AM', '#e95f21'],
    ['afternoon', 14, '2PM', '#c74816'],
    ['evening', 20, '8PM', '#7862c8'],
  ])(
    'draws a busiest hour in the %s textured in its part’s colour, labelled with the hour',
    (_, hour, label, color) => {
      const bars = hourBars(hourly, { hour, contributions: 1 }, theme);

      expect(bars[hour].itemStyle).toMatchObject({ color: { image: { color } }, borderColor: color });
      expect(bars[hour].label).toEqual({
        show: true,
        position: 'top',
        formatter: label,
        color: '#28272d',
        fontSize: 10,
      });
      expect(bars.filter((bar) => bar.itemStyle.borderColor === color)).toHaveLength(6);
      expect(bars.filter((bar) => bar.label)).toHaveLength(1);
    },
  );

  it('labels no bar in a year without contributions', () => {
    const bars = hourBars(new Array(24).fill(0), null, theme);

    expect(bars.filter((bar) => bar.label)).toHaveLength(0);
  });

  it('carries each hour’s contributions as its value', () => {
    const counts = Array.from({ length: 24 }, (_, hour) => hour * 2);

    expect(hourBars(counts, { hour: 23, contributions: 46 }, theme).map((bar) => bar.value)).toEqual(counts);
  });
});

describe('formatHour', () => {
  it.each([
    [0, '12AM'],
    [9, '9AM'],
    [12, '12PM'],
    [23, '11PM'],
  ])('writes hour %i as %s', (hour, written) => {
    expect(formatHour(hour)).toBe(written);
  });
});
