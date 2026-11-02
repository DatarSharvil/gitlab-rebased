import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from '../archetype';
import { EMBLEM, EMBLEMS, emblemCells } from './emblems';

describe('the emblems', () => {
  it('reads a path of rows into the cells it fills', () => {
    expect(emblemCells('M24 5h2v1h-2zM30 6h1v2h-1z')).toEqual([
      { x: 24, y: 5 },
      { x: 25, y: 5 },
      { x: 30, y: 6 },
      { x: 30, y: 7 },
    ]);
  });

  it('gives each archetype its own mark, inside the emblem’s grid', () => {
    const marks = ARCHETYPE_KEYS.map((key) => emblemCells(EMBLEMS[key].main));
    expect(new Set(marks.map((cells) => JSON.stringify(cells))).size).toBe(6);
    for (const cells of marks) {
      expect(cells.length).toBeGreaterThan(500);
      for (const { x, y } of cells) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(EMBLEM.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(EMBLEM.height);
      }
    }
  });

  it('keeps each ghost layer off its mark', () => {
    for (const key of ARCHETYPE_KEYS) {
      const main = new Set(emblemCells(EMBLEMS[key].main).map(({ x, y }) => `${x},${y}`));
      const ghost = emblemCells(EMBLEMS[key].ghost);
      expect(ghost.length).toBeGreaterThan(200);
      expect(ghost.filter(({ x, y }) => main.has(`${x},${y}`))).toEqual([]);
    }
  });

  it('foils the pioneer’s and the artisan’s', () => {
    expect(ARCHETYPE_KEYS.filter((key) => EMBLEMS[key].foil)).toEqual(['pioneer', 'artisan']);
  });
});
