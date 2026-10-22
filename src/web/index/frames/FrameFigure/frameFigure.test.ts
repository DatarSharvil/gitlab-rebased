import { describe, expect, it } from 'vitest';
import { figureAt, figureWidth, formatFigure } from './frameFigure';

describe('the frame figure', () => {
  it('counts up as the frame enters, in whole numbers', () => {
    expect(figureAt(39, 0.1)).toBe(13);
    expect(figureAt(7, 0.1)).toBe(2);
  });

  it('reaches the exact value once the frame has entered, a million included', () => {
    expect(figureAt(1_000_000, 0.3)).toBe(1_000_000);
  });
});

describe('the formatted figure', () => {
  it("groups thousands with commas, as the rest of the site does whatever the reader's locale", () => {
    expect(formatFigure(1_000_000)).toBe('1,000,000');
    expect(formatFigure(2289)).toBe('2,289');
    expect(formatFigure(0)).toBe('0');
  });
});

describe('the figure width', () => {
  it.each([
    [1_000_000, 4.42],
    [2289, 2.5],
    [39, 1.15],
    [-871, 2.3],
    [-1_000_000, 5],
  ])('allows %d the width it measures in GitLab Sans (%sem), so it fits its column', (value, measured) => {
    expect(figureWidth(value)).toBeGreaterThanOrEqual(measured);
    expect(figureWidth(value)).toBeLessThan(measured * 1.05);
  });
});
