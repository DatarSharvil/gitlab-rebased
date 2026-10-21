import { describe, expect, it } from 'vitest';
import { GRID_CELLS, litCells } from './frameVisualisation';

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
