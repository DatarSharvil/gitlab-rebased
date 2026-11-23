import { describe, expect, it } from 'vitest';
import { isYear, withinTheYear, yearUntil } from './years';

describe('a year', () => {
  it.each(['2026', '9999'])('is four digits: %s', (value) => {
    expect(isYear(value)).toBe(true);
  });

  it.each([
    ['two digits', '25'],
    ['four with a leading zero, which is two digits to the date constructor', '0025'],
    ['five', '20265'],
  ])('is not %s', (_case, value) => {
    expect(isYear(value)).toBe(false);
  });
});

describe('the window a year is', () => {
  it.each([
    ['the first instant', '2026-01-01T00:00:00.000Z'],
    ['the last', '2026-12-31T23:59:59.999Z'],
  ])('holds %s', (_case, instant) => {
    expect(withinTheYear(instant, 2026)).toBe(true);
  });

  it.each([
    ['the millisecond before it', '2025-12-31T23:59:59.999Z'],
    ['the millisecond after it', '2027-01-01T00:00:00.000Z'],
  ])('does not hold %s', (_case, instant) => {
    expect(withinTheYear(instant, 2026)).toBe(false);
  });

  it.each([['a string that is no date', 'last tuesday']])(
    'holds %s in no year, rather than throwing over it',
    (_case, instant) => {
      expect(() => withinTheYear(instant, 2026)).not.toThrow();
      expect(withinTheYear(instant, 2026)).toBe(false);
    },
  );
});

describe('a year named with how far its report goes', () => {
  it('reads to the UTC day it was gathered while the year was open', () => {
    expect(yearUntil({ year: '2026', gatheredAt: '2026-09-01T14:00:00.000Z' })).toBe('2026 · until Sep 1');
  });

  it('reads the day in UTC, where it is a day behind places east of it', () => {
    expect(yearUntil({ year: '2026', gatheredAt: '2026-08-31T23:30:00.000Z' })).toBe('2026 · until Aug 31');
  });

  it('still reads to the day when gathered in its last millisecond', () => {
    expect(yearUntil({ year: '2026', gatheredAt: '2026-12-31T23:59:59.999Z' })).toBe('2026 · until Dec 31');
  });

  it('is the year alone once gathered after it ended', () => {
    expect(yearUntil({ year: '2026', gatheredAt: '2027-01-03T08:00:00.000Z' })).toBe('2026');
  });
});
