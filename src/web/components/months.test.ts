import { describe, expect, it } from 'vitest';
import { MONTH_ABBREVIATIONS, MONTHS, peakOf } from './months';

describe('the months', () => {
  it('names each month in full and in three letters', () => {
    expect([MONTHS[0], MONTHS[11]]).toEqual(['January', 'December']);
    expect(MONTH_ABBREVIATIONS).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
  });

  it('finds the month most was merged in, and its pace against the others', () => {
    expect(peakOf([1, 1, 6, 1, 1, 1, 1, 1, 1, 1, 1, 1])).toEqual({ month: 2, merged: 6, pace: 6 });
  });

  it('takes the first of two tied months', () => {
    expect(peakOf([0, 4, 0, 4])?.month).toBe(1);
  });

  it('has no peak in a year nothing was merged in', () => {
    expect(peakOf(Array.from({ length: 12 }, () => 0))).toBeNull();
    expect(peakOf([])).toBeNull();
  });
});
