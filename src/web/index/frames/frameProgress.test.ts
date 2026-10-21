import { describe, expect, it } from 'vitest';
import { entered, figureAt, figureWidth, formatFigure, GRID_CELLS, litCells, shownProgress } from './frameProgress';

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

describe('the visualisation grid', () => {
  it('is a square of 100 cells', () => {
    expect(GRID_CELLS).toBe(100);
  });

  it('is empty for a figure of 0', () => {
    expect(litCells(0, 1)).toBe(0);
  });

  it('is full for 1,000,000, and no fuller beyond it', () => {
    expect(litCells(1_000_000, 1)).toBe(GRID_CELLS);
    expect(litCells(5_000_000, 1)).toBe(GRID_CELLS);
  });

  it('lights at least one cell for a figure of 1, so a little work still shows', () => {
    expect(litCells(1, 1)).toBeGreaterThanOrEqual(1);
  });

  it('lights more cells for a bigger figure, short of full below a million', () => {
    const lit = [1, 39, 2289, 999_999].map((value) => litCells(value, 1));
    expect(lit).toEqual([...lit].sort((a, b) => a - b));
    expect(new Set(lit).size).toBe(lit.length);
    expect(Math.max(...lit)).toBeLessThan(GRID_CELLS);
  });

  it('sizes a negative figure, such as net lines, by how far it is from 0', () => {
    expect(litCells(-871, 1)).toBe(litCells(871, 1));
  });

  it("fills with progress, from none at 0 to the figure's cells at 1", () => {
    expect(litCells(1_000_000, 0)).toBe(0);
    expect(litCells(1_000_000, 0.5)).toBe(50);
    expect(litCells(1_000_000, 2)).toBe(GRID_CELLS);
  });
});

describe('a frame entrance', () => {
  it('starts hidden when the frame pins', () => {
    expect(entered(0)).toBe(0);
  });

  it('is complete by progress 0.3 and holds, as the count-up does', () => {
    expect(entered(0.15)).toBeCloseTo(0.5);
    expect(entered(0.3)).toBe(1);
    expect(entered(1)).toBe(1);
  });

  it('stays within 0 and 1 when scroll overshoots', () => {
    expect(entered(-0.2)).toBe(0);
    expect(entered(1.4)).toBe(1);
  });
});
