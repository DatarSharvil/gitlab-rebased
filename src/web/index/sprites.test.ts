import { describe, expect, it } from 'vitest';
import { ORANGE } from './palette';
import { spriteForm, spritePixel, spritePixels, spriteSize } from './sprites';

describe('the room sprites', () => {
  it('draws a sprite in its colour, with a lighter and a darker edge', () => {
    const inks = new Set(spritePixels('tree', ORANGE).map(({ ink }) => ink.join()));
    expect(inks.has(ORANGE.join())).toBe(true);
    expect(inks.size).toBeGreaterThanOrEqual(3);
  });

  it('keeps every pixel inside the glyph', () => {
    for (const sprite of ['tree', 'land', 'rock', 'crystal', 'stone', 'gate', 'slab'] as const) {
      const { width, height } = spriteSize(sprite);
      for (const { x, y } of spritePixels(sprite, ORANGE)) {
        expect(x).toBeLessThan(width);
        expect(y).toBeLessThan(height);
      }
    }
  });

  it('sizes its pixels to fill the square it stands for, never below one', () => {
    expect(spritePixel('tree', 24)).toBe(3);
    expect(spritePixel('tree', 3)).toBe(1);
  });

  it('turns squares into the room’s sprite as they land, and back as they leave', () => {
    expect(spriteForm(undefined, 'tree', 0)).toEqual([]);
    expect(spriteForm(undefined, 'tree', 1)).toEqual([{ sprite: 'tree', weight: 1 }]);
    expect(spriteForm('tree', 'rock', 0)).toEqual([{ sprite: 'tree', weight: 1 }]);
    expect(spriteForm('tree', undefined, 0.5)).toEqual([]);
  });
});
