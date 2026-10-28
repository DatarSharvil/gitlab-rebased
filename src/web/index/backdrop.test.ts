import { describe, expect, it } from 'vitest';
import { BACKDROPS, backdropInk, backdropTile, drawBackdrop } from './backdrop';

const density = (backdrop: (typeof BACKDROPS)[number]) => {
  const { pixels } = backdropTile(backdrop);
  return pixels.filter((ink) => ink > 0).length / pixels.length;
};

describe('backdropTile', () => {
  it.each(BACKDROPS)('draws %s the same every time', (backdrop) => {
    expect(drawBackdrop[backdrop]().pixels).toEqual(drawBackdrop[backdrop]().pixels);
  });

  it.each(BACKDROPS)('reads %s as one endless tiling, whichever copy of the tile a pixel falls in', (backdrop) => {
    const tile = backdropTile(backdrop);
    for (let at = 0; at < 200; at++) {
      const [x, y] = [(at * 37) % 97, (at * 53) % 89];
      expect(backdropInk(tile, x + tile.size, y - 3 * tile.size)).toEqual(backdropInk(tile, x, y));
    }
  });

  it('keeps the void nearly empty, the stars sparse, and the cells and forest busier', () => {
    expect(density('void')).toBeGreaterThan(0.001);
    expect(density('void')).toBeLessThan(0.01);
    expect(density('stars')).toBeGreaterThan(0.01);
    expect(density('stars')).toBeLessThan(0.05);
    expect(density('forest')).toBeGreaterThan(0.05);
    expect(density('forest')).toBeLessThan(0.3);
    expect(density('cells')).toBeGreaterThan(0.08);
    expect(density('cells')).toBeLessThan(0.35);
  });

  it.each(BACKDROPS)('paints %s only in its own inks', (backdrop) => {
    const { inks, pixels } = backdropTile(backdrop);
    expect(Math.max(...pixels)).toBe(inks.length);
  });
});
