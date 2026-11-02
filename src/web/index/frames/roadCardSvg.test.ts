import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardFont, RoadCardDraw } from './roadCardDrawing';
import { cardFaces, facesMeasure, roadCardSvg } from './roadCardSvg';

const bytes = (name: string): ArrayBuffer => {
  const read = readFileSync(`src/web/assets/fonts/${name}`);
  return read.buffer.slice(read.byteOffset, read.byteOffset + read.byteLength);
};

const faces = cardFaces({
  sansRegular: bytes('GitLabSans-Regular.ttf'),
  monoRegular: bytes('GitLabMono-Regular.ttf'),
});

const FONT: CardFont = { family: 'sans', size: 40 };
const TEXT = 'A HANDLE TOO LONG FOR ITS ROOM';

const svgOf = (...draws: RoadCardDraw[]) => roadCardSvg({ width: 1000, height: 200, draws }, faces);

const placed = (fit?: number) => {
  const svg = svgOf({ kind: 'text', text: TEXT, x: 500, y: 50, font: FONT, colour: '#fff', spacing: 0, fit });
  const [, squeeze, left] = /matrix\(([\d.]+) 0 0 1 ([\d.-]+) 0\)/.exec(svg) ?? [];
  return { squeeze: Number(squeeze), left: Number(left) };
};

describe('the card as SVG', () => {
  const width = facesMeasure(faces)(TEXT, FONT, 0);

  it('squeezes text to the width it may take, from where it starts', () => {
    expect(placed(width / 2)).toEqual({ squeeze: expect.closeTo(0.5, 2), left: 500 });
  });

  it('leaves text that fits unsqueezed', () => {
    expect(placed(width * 2)).toEqual({ squeeze: 1, left: 500 });
  });

  it('sets all its text as outlines, so it reads the same wherever it is drawn', () => {
    const svg = svgOf({ kind: 'text', text: TEXT, x: 0, y: 50, font: FONT, colour: '#fff', spacing: 0 });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1000" height="200"/);
    expect(svg).not.toMatch(/<text\b/);
  });

  it('paints a gradient where a draw asks for one', () => {
    const svg = svgOf({
      kind: 'path',
      d: 'M0 0h10v10h-10z',
      x: 0,
      y: 0,
      scale: 1,
      fill: {
        from: { x: 0, y: 0 },
        to: { x: 10, y: 10 },
        stops: [
          [0, '#fff'],
          [1, '#000'],
        ],
      },
    });
    expect(svg).toMatch(/<linearGradient id="(\w+)"[^>]*>.*<\/linearGradient>.*fill="url\(#\1\)"/);
  });
});
