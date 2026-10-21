import { describe, expect, it } from 'vitest';
import { figureAt, figureWidth, formatFigure, shownProgress } from './frameProgress';

describe('the frame figure', () => {
  it('counts up from 0 at the start of the frame', () => {
    expect(figureAt(39, 0)).toBe(0);
  });

  it('is part of the way there before progress 0.3', () => {
    expect(figureAt(1_000_000, 0.15)).toBe(500_000);
  });

  it('reaches the exact value at progress 0.3 and holds it, so it is right scrolling either way', () => {
    for (const progress of [0.3, 0.5, 1]) {
      expect(figureAt(39, progress)).toBe(39);
      expect(figureAt(1_000_000, progress)).toBe(1_000_000);
    }
  });

  it('shows whole numbers while counting', () => {
    expect(figureAt(39, 0.1)).toBe(13);
    expect(figureAt(7, 0.1)).toBe(2);
  });

  it('treats progress outside 0 to 1 as its nearest end', () => {
    expect(figureAt(39, -0.5)).toBe(0);
    expect(figureAt(39, 2)).toBe(39);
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

describe('the progress a frame shows', () => {
  it('follows the scroll when motion is allowed', () => {
    expect(shownProgress(0.2, false)).toBe(0.2);
  });

  it('is the finished state under reduced motion, wherever the scroll is', () => {
    expect(shownProgress(0, true)).toBe(1);
    expect(shownProgress(0.2, true)).toBe(1);
  });

  it('stays between 0 and 1', () => {
    expect(shownProgress(-0.1, false)).toBe(0);
    expect(shownProgress(1.2, false)).toBe(1);
  });
});
