import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from '../../index/archetype';
import { EMBLEM, EMBLEMS } from './emblems';

const ROW = /M(\d+) (\d+)h(\d+)v(\d+)h-?\d+z/g;

const emblemCells = (path: string) =>
  [...path.matchAll(ROW)].flatMap(([, left, top, width, height]) =>
    Array.from({ length: Number(width) * Number(height) }, (_, index) => ({
      x: Number(left) + Math.floor(index / Number(height)),
      y: Number(top) + (index % Number(height)),
    })),
  );

describe('the emblems', () => {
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
