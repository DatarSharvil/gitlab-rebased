import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../testing/recordingCanvas';
import { contextOf } from './kitDither';
import { digits, digitsWidth, duoDraw, duoW, glyph } from './pixelType';

const recorded = () => {
  const { canvas, drawn } = recordingCanvas(64, 64);
  return { g: contextOf(canvas), rects: () => drawn.filter(({ call }) => call === 'fillRect').map(({ args }) => args) };
};

describe('glyph', () => {
  it.each([
    [13, '1110111111011111111110001000000100000000001111111'],
    [34, '0001000100100110010010111110011111000111000011100'],
  ])("draws the kit's collectible glyph for seed %i", (seed, bits) => {
    expect(
      glyph(seed)
        .map((on) => (on ? 1 : 0))
        .join(''),
    ).toBe(bits);
  });

  it('is mirrored about its middle column', () => {
    for (let seed = 0; seed < 40; seed++) {
      const cells = glyph(seed);
      for (let row = 0; row < 7; row++)
        for (let column = 0; column < 7; column++) expect(cells[row * 7 + column]).toBe(cells[row * 7 + 6 - column]);
    }
  });
});

describe('digits', () => {
  it('prints a 3 by 5 digit at its scale, one rect per lit cell', () => {
    const { g, rects } = recorded();
    digits(g, '7', 10, 20, 2, '#ffffff');
    expect(rects()).toEqual([
      [10, 20, 2, 2],
      [12, 20, 2, 2],
      [14, 20, 2, 2],
      [14, 22, 2, 2],
      [14, 24, 2, 2],
      [14, 26, 2, 2],
      [14, 28, 2, 2],
    ]);
  });

  it('advances four cells a character and two for one it has no shape for', () => {
    const { g, rects } = recorded();
    digits(g, '1?1', 0, 0, 1, '#ffffff');
    const columns = new Set(rects().map(([x]) => x));
    expect([...columns].sort((a, b) => Number(a) - Number(b))).toEqual([0, 1, 2, 6, 7, 8]);
  });

  it('draws M five cells wide and N four, so neither reads as H or an arch', () => {
    for (const [q, w] of [
      ['M', 5],
      ['N', 4],
      ['H', 3],
    ] as const) {
      const { g, rects } = recorded();
      digits(g, q, 0, 0, 1, '#ffffff');
      expect(Math.max(...rects().map(([x]) => Number(x))) + 1).toBe(w);
    }
  });

  it('measures what it draws, one cell between shapes and none after', () => {
    expect(digitsWidth('JAN')).toBe(3 + 1 + 3 + 1 + 4);
    expect(digitsWidth('MAR')).toBe(5 + 1 + 3 + 1 + 3);
    expect(digitsWidth('1?1', 2)).toBe((3 + 1 + 2 + 3) * 2);
    expect(digitsWidth('')).toBe(0);
  });

  it('has a shape for every letter, digit and mark a project name keeps', () => {
    const blank = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_./'].filter((q) => {
      const { g, rects } = recorded();
      digits(g, q, 0, 0, 1, '#ffffff');
      return rects().length === 0;
    });
    expect(blank).toEqual([]);
  });
});

describe('the Duo block letters', () => {
  it("measure a line the way the kit's duoW does", () => {
    expect(duoW('BOOT CHIP', 5)).toBeCloseTo(44.8855, 4);
  });

  it("draw the kit's blocks and return where the line ends", () => {
    const { g, rects } = recorded();
    expect(duoDraw(g, 'RB', 0, 0, 10, '#ffffff')).toBeCloseTo(17.4, 6);
    expect(rects().slice(0, 4)).toEqual([
      [4, 3, 2, 1],
      [4, 4, 2, 2],
      [0, 3, 2, 1],
      [4, 9, 2, 1],
    ]);
    expect(rects()).toHaveLength(24);
  });
});
