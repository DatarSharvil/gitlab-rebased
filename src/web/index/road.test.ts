import { describe, expect, it } from 'vitest';
import { ORANGE, PINK, PURPLE } from './palette';
import { roadColour, roadPixels } from './road';

describe('the road into a room', () => {
  it('runs orange at the lead block, through pink, to purple behind it', () => {
    expect(roadColour(0)).toEqual(ORANGE);
    expect(roadColour(260 * 0.38)).toEqual(PINK);
    expect(roadColour(10_000)).toEqual(PURPLE);
  });

  it('lays the path on whole pixels, one pixel per cell of the grid, nearest the lead block first', () => {
    const path = Array.from({ length: 41 }, (_, index) => ({ x: index, y: index / 2 }));
    const pixels = roadPixels(path, 4, false);
    expect(pixels[0]).toMatchObject({ x: 40, y: 20, colour: ORANGE });
    expect(pixels.every(({ x, y }) => x % 4 === 0 && y % 4 === 0)).toBe(true);
    expect(new Set(pixels.map(({ x, y }) => `${x},${y}`)).size).toBe(pixels.length);
  });

  it('cools an older road to purple all along', () => {
    expect(
      roadPixels(
        [
          { x: 0, y: 0 },
          { x: 9, y: 0 },
        ],
        2,
        true,
      ).map(({ colour }) => colour),
    ).toEqual([PURPLE, PURPLE]);
  });
});
