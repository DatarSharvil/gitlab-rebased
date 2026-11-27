import { describe, expect, it } from 'vitest';
import { artDrawing } from './emblemFrames';

describe('an emblem frame', () => {
  it('is one square raster of the art at the size asked for', () => {
    const drawing = artDrawing('guardian', 128, 1);

    expect(drawing).toMatchObject({ width: 128, height: 128 });
    expect(drawing.ops).toEqual([
      expect.objectContaining({
        kind: 'raster',
        x: 0,
        y: 0,
        w: 128,
        h: 128,
        raster: expect.objectContaining({ width: 128, height: 128 }),
      }),
    ]);
  });
});
