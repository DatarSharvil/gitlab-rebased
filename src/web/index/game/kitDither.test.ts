import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../testing/recordingCanvas';
import { B8, bay, curtains, ditherV } from './kitDither';

const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;

const recordingFactory = () => {
  const made: ReturnType<typeof recordingCanvas>[] = [];
  return {
    made,
    canvasOf: (width: number, height: number) => {
      const recording = recordingCanvas(width, height);
      made.push(recording);
      return recording.canvas;
    },
  };
};

const putData = (recording: ReturnType<typeof recordingCanvas> | undefined): Uint8ClampedArray => {
  const put = recording?.drawn.find(({ call }) => call === 'putImageData');
  if (!put) throw new Error('nothing was put on the canvas');
  return (put.args[0] as { data: Uint8ClampedArray }).data;
};

describe('bay, the 4 by 4 threshold', () => {
  it('holds the kit’s Bayer order offset by half a step', () => {
    expect([bay(0, 0), bay(1, 0), bay(2, 1), bay(3, 3)]).toEqual([0.5 / 16, 8.5 / 16, 14.5 / 16, 5.5 / 16]);
  });

  it('repeats every four pixels', () => {
    expect(bay(5, 6)).toBe(bay(1, 2));
  });
});

describe('the wipe curtains', () => {
  it("cover the kit's share of an 8 by 8 tile at each of 17 levels, never all of it", () => {
    const { made, canvasOf: factory } = recordingFactory();
    curtains(factory);
    const covered = made.map(({ drawn }) => drawn.filter(({ call }) => call === 'fillRect').length);
    expect(covered).toEqual([0, 1, 3, 6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46, 50, 54, 58]);
  });

  it("use the kit's B8 levels, which are not a true 8 by 8 Bayer matrix", () => {
    expect(B8[0]?.slice(0, 4)).toEqual([0, 32 / 64, 8 / 64, 40 / 64]);
    expect(B8[0]?.[4]).toBe(8 / 64);
  });
});

describe('ditherV', () => {
  it('runs top to bottom through the stops, the rows between dithered on the 4 by 4 threshold', () => {
    const { made, canvasOf: factory } = recordingFactory();
    ditherV(factory, 4, 4, ['#000000', '#ffffff'], 2);
    const data = putData(made[0]);
    const row = (y: number) => [0, 1, 2, 3].map((x) => (data[(y * 4 + x) * 4] === 255 ? 1 : 0));
    expect([row(0), row(1), row(2), row(3)]).toEqual([
      [0, 0, 0, 0],
      [0, 1, 0, 0],
      [1, 0, 1, 1],
      [1, 1, 1, 1],
    ]);
  });

  it('paints every pixel opaque', () => {
    const { made, canvasOf: factory } = recordingFactory();
    ditherV(factory, 3, 3, ['#123456', '#654321', '#abcdef'], 4);
    const data = putData(made[0]);
    expect([...data].filter((_, index) => index % 4 === 3).every((alpha) => alpha === 255)).toBe(true);
  });

  it('returns a canvas of the size asked for', () => {
    expect(ditherV(canvasOf, 5, 7, ['#000000', '#ffffff'], 2)).toMatchObject({ width: 5, height: 7 });
  });
});
