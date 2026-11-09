import { describe, expect, it } from 'vitest';
import { formatFigure } from './figureFormat';

describe('the formatted figure', () => {
  it("groups thousands with commas, as the rest of the site does whatever the reader's locale", () => {
    expect(formatFigure(1_000_000)).toBe('1,000,000');
    expect(formatFigure(2289)).toBe('2,289');
    expect(formatFigure(0)).toBe('0');
  });

  it('shows the decimal places asked for', () => {
    expect(formatFigure(188.84, { decimalPlaces: 1 })).toBe('188.8');
    expect(formatFigure(50, { decimalPlaces: 1 })).toBe('50.0');
    expect(formatFigure(1372.4, { decimalPlaces: 0 })).toBe('1,372');
  });

  it('signs a figure when asked', () => {
    expect(formatFigure(871, { signDisplay: 'exceptZero' })).toBe('+871');
  });
});
