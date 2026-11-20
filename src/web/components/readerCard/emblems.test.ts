import { describe, expect, it } from 'vitest';
import { ARCHETYPE_KEYS } from '../../index/archetype';
import { emblemCells } from '../../index/game/end/emblemArt';
import { EMBLEM, emblemLayers } from './emblems';

const ROW = /M(\d+) (\d+)h(\d+)v1h-\d+z/g;

const cellsOf = (key: (typeof ARCHETYPE_KEYS)[number]) =>
  emblemLayers(key)
    .flatMap(({ d }) =>
      [...d.matchAll(ROW)].flatMap(([, left, top, width]) =>
        Array.from({ length: Number(width) }, (_, index) => `${Number(left) + index},${top}`),
      ),
    )
    .sort();

describe('the dashboard emblem', () => {
  it('draws each archetype’s own shape flat, cell for cell the front of the card’s emblem', () => {
    const shapes = ARCHETYPE_KEYS.map(cellsOf);
    expect(new Set(shapes.map((cells) => cells.join('|'))).size).toBe(6);
    ARCHETYPE_KEYS.forEach((key, index) => {
      const front = emblemCells(key, 1).map(({ x, y }) => `${x},${y}`);
      expect(shapes[index]).toEqual(front.sort());
      for (const cell of shapes[index] ?? []) {
        const [x, y] = cell.split(',').map(Number) as [number, number];
        expect(x).toBeLessThan(EMBLEM.width);
        expect(y).toBeLessThan(EMBLEM.height);
      }
    });
  });

  it('paints each cell once, one path per colour', () => {
    for (const key of ARCHETYPE_KEYS) {
      const fills = emblemLayers(key).map(({ fill }) => fill);
      expect(new Set(fills).size).toBe(fills.length);
      const cells = cellsOf(key);
      expect(new Set(cells).size).toBe(cells.length);
    }
  });
});
