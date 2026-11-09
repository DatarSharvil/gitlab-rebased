import { describe, expect, it } from 'vitest';
import { type Drawn, recordingCanvas } from '../../testing/recordingCanvas';
import { drawGate, gateLogin } from './gate';
import type { CanvasOf } from './kitDither';

const W = 160;
const H = 90;

const standing = () => {
  const made: Drawn[][] = [];
  const canvasOf: CanvasOf = (width, height) => {
    const { canvas, drawn } = recordingCanvas(width, height);
    made.push(drawn);
    return canvas;
  };
  const gate = gateLogin(canvasOf, W, H);
  const screen = recordingCanvas(W, H);
  const beamPixels = () =>
    made
      .flat()
      .filter(({ call }) => call === 'putImageData')
      .map(({ args }) => Array.from((args[0] as { data: Uint8ClampedArray }).data))
      .at(-1) ?? [];
  const draw = (T: number, still: boolean) => {
    screen.drawn.length = 0;
    drawGate(screen.canvas.getContext('2d') as CanvasRenderingContext2D, gate, { T, still });
    return { screen: [...screen.drawn], beam: beamPixels() };
  };
  return { gate, draw };
};

const opaque = (pixels: number[]) => pixels.filter((_, index) => index % 4 === 3 && pixels[index] === 255).length;

describe('the gate field', () => {
  it('stands the night, its breathing grid of blocks and then the beam over them', () => {
    const { gate, draw } = standing();
    const { screen } = draw(1, false);
    const images = screen.filter(({ call }) => call === 'drawImage').map(({ args }) => args[0]);

    expect(images[0]).toBe(gate.base);
    expect(images.at(-1)).toBe(gate.beam);
    expect(screen.some(({ call, fill }) => call === 'fillRect' && String(fill).startsWith('rgba(111,107,120'))).toBe(
      true,
    );
  });

  it('lights a band across the field and leaves the night either side of it', () => {
    const { draw } = standing();
    const lit = opaque(draw(0, true).beam);

    expect(lit).toBeGreaterThan(W * H * 0.1);
    expect(lit).toBeLessThan(W * H * 0.9);
  });

  it('breathes in motion, the grid and the beam both', () => {
    const { draw } = standing();
    const [early, late] = [draw(0, false), draw(2.5, false)];
    draw(2.6, false);
    const later = draw(2.7, false);

    expect(late.screen).not.toEqual(early.screen);
    expect(later.beam).not.toEqual(early.beam);
  });

  it('holds still under reduced motion', () => {
    const { draw } = standing();

    expect(draw(4, true)).toEqual(draw(0, true));
  });

  it('lights the beam in no brand orange', () => {
    const { draw } = standing();
    const pixels = draw(0, true).beam;
    const orange = pixels.filter(
      (_, index) => index % 4 === 0 && pixels[index] === 251 && pixels[index + 1] === 128 && pixels[index + 2] === 23,
    );

    expect(orange).toEqual([]);
  });
});
