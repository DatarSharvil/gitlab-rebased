import { describe, expect, it } from 'vitest';
import { TANUKI_ORANGE, TANUKI_PINK, TANUKI_PURPLE } from './palette';
import { roadColour, roadLevel, roadY, roomAt, SPAN } from './road';

describe('the road', () => {
  it('runs orange at the walker, through pink, to purple behind it', () => {
    expect(roadColour(0)).toEqual(TANUKI_ORANGE);
    expect(roadColour(900 * 0.38)).toEqual(TANUKI_PINK);
    expect(roadColour(10_000)).toEqual(TANUKI_PURPLE);
  });

  it('gives each room its stretch of road, a span wide about where the walker stands', () => {
    expect([0, SPAN * 0.49, SPAN * 0.51, SPAN * 2].map(roomAt)).toEqual([0, 0, 1, 2]);
  });

  it('runs at each room’s level, and steps at the edge between rooms', () => {
    const roads = [undefined, 5, 8];
    expect(roadLevel(roads, SPAN)).toBe(5);
    expect(roadLevel(roads, SPAN * 2)).toBe(8);
    expect(roadY(roads, SPAN)).toBe(5);
    expect(roadY(roads, SPAN * 1.5)).toBeCloseTo(6.5);
    expect(roadY(roads, SPAN * 2)).toBe(8);
  });

  it('carries the nearest room’s level past the rooms with no road, the cover and the card', () => {
    const roads = [undefined, 5, 8, undefined];
    expect(roadLevel(roads, 0)).toBe(5);
    expect(roadLevel(roads, -SPAN * 3)).toBe(5);
    expect(roadLevel(roads, SPAN * 3)).toBe(8);
    expect(roadLevel(roads, SPAN * 9)).toBe(8);
  });
});
