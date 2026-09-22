import { describe, expect, it } from 'vitest';
import { isYear, theYear, withinTheYear } from './years';

describe('a year', () => {
  it.each(['2019', '2026', '9999'])('is four digits: %s', (value) => {
    expect(isYear(value)).toBe(true);
  });

  it.each([
    ['two digits', '25'],
    ['four with a leading zero, which is two digits to the date constructor', '0025'],
    ['five', '20265'],
    ['a word', 'last'],
    ['nothing at all', ''],
    ['a number with a year in it', '2026.5'],
    ['one spelled in another script', '٢٠٢٦'],
    ['a path a rest parameter collected', '2026/extra'],
    ['one with a newline after it, which anchors alone would admit', '2026\n'],
  ])('is not %s', (_case, value) => {
    expect(isYear(value)).toBe(false);
  });
});

describe('the window a year is', () => {
  it('opens at the first millisecond of it, in UTC', () => {
    expect(theYear(2026).startDate).toBe('2026-01-01T00:00:00.000Z');
  });

  it('closes on the last millisecond of it, so nothing of December is outside the year', () => {
    expect(theYear(2026).endDate).toBe('2026-12-31T23:59:59.999Z');
  });

  it.each([
    ['the first instant', '2026-01-01T00:00:00.000Z'],
    ['the last', '2026-12-31T23:59:59.999Z'],
    ['an hour in the middle', '2026-06-15T12:00:00.000Z'],
  ])('holds %s', (_case, instant) => {
    expect(withinTheYear(instant, 2026)).toBe(true);
  });

  it.each([
    ['the millisecond before it', '2025-12-31T23:59:59.999Z'],
    ['the millisecond after it', '2027-01-01T00:00:00.000Z'],
    ['a year either side', '2025-06-15T12:00:00.000Z'],
  ])('does not hold %s', (_case, instant) => {
    expect(withinTheYear(instant, 2026)).toBe(false);
  });

  it('reads an instant in UTC wherever the run is, so a January gather keeps December out', () => {
    // A New Year's Eve evening in Los Angeles is already the next year in UTC.
    expect(withinTheYear('2027-01-01T04:00:00.000Z', 2026)).toBe(false);
    expect(withinTheYear('2026-01-01T04:00:00.000Z', 2026)).toBe(true);
  });

  it.each([
    ['a string that is no date', 'last tuesday'],
    ['an empty one', ''],
    ['one with a year the calendar has no room for', '+275761-01-01T00:00:00Z'],
  ])('holds %s in no year, rather than throwing over it', (_case, instant) => {
    expect(() => withinTheYear(instant, 2026)).not.toThrow();
    expect(withinTheYear(instant, 2026)).toBe(false);
  });

  it('answers the question a query argument would have asked, for a record that could not carry one', () => {
    const { startDate, endDate } = theYear(2026);

    for (const instant of [startDate, endDate]) {
      expect(withinTheYear(instant, 2026), instant).toBe(true);
    }
  });
});
