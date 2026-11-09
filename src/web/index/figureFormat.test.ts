import { describe, expect, it } from 'vitest';
import { formatFigure, roundUnit } from './figureFormat';

describe('the formatted figure', () => {
  it("groups thousands with commas, as the rest of the site does whatever the reader's locale", () => {
    expect(formatFigure(1_000_000)).toBe('1,000,000');
    expect(formatFigure(2289)).toBe('2,289');
    expect(formatFigure(0)).toBe('0');
  });
});

describe('the unit a room counts in', () => {
  it('is the smallest of 1, 2 and 5 times a power of ten that keeps the count within the cap', () => {
    expect(roundUnit(0, 12)).toBe(1);
    expect(roundUnit(12, 12)).toBe(1);
    expect(roundUnit(13, 12)).toBe(2);
    expect(roundUnit(25, 12)).toBe(5);
    expect(roundUnit(1_981, 99)).toBe(50);
    expect(roundUnit(250_000, 99)).toBe(5_000);
  });

  it('takes 25 between 20 and 50 where asked', () => {
    expect(roundUnit(1_000, 40, { quarter: true })).toBe(25);
    expect(roundUnit(1_001, 40, { quarter: true })).toBe(50);
    expect(roundUnit(1_000, 40)).toBe(50);
    expect(roundUnit(250, 12, { quarter: true })).toBe(25);
  });
});
