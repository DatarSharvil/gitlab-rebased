import { describe, expect, it } from 'vitest';
import { chartColors } from '../../components/charts';
import { formatHour, hourBars } from './hourBars';

const colors = chartColors({ getPropertyValue: (token) => token });

const hourly = Array.from({ length: 24 }, () => 1);

describe('hourBars', () => {
  it.each([
    ['night', 3, '3AM', '--gl-color-neutral-400'],
    ['morning', 10, '10AM', '--gl-color-orange-300'],
    ['afternoon', 14, '2PM', '--gl-color-orange-500'],
    ['evening', 20, '8PM', '--gl-color-purple-500'],
  ])('draws a busiest hour in the %s in its part’s colour, labelled with the hour', (_, hour, label, color) => {
    const bars = hourBars(hourly, { hour, contributions: 1 }, colors);

    expect(bars[hour].itemStyle.color).toBe(color);
    expect(bars[hour].label).toEqual({
      show: true,
      position: 'top',
      formatter: label,
      color: '--gl-text-color-default',
      fontSize: 10,
    });
    expect(bars.filter((bar) => bar.itemStyle.color === color)).toHaveLength(6);
    expect(bars.filter((bar) => bar.label)).toHaveLength(1);
  });

  it('labels no bar in a year without contributions', () => {
    const bars = hourBars(new Array(24).fill(0), { hour: 0, contributions: 0 }, colors);

    expect(bars.filter((bar) => bar.label)).toHaveLength(0);
  });

  it('carries each hour’s contributions as its value', () => {
    const counts = Array.from({ length: 24 }, (_, hour) => hour * 2);

    expect(hourBars(counts, { hour: 23, contributions: 46 }, colors).map((bar) => bar.value)).toEqual(counts);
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
