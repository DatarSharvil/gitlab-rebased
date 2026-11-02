import { readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import type { CardFont, RoadCardDraw } from './roadCardDrawing';
import { cardFaces, facesMeasure, roadCardSvg } from './roadCardSvg';
import { STAMP_WEAR } from './yourCardFrame';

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

const inked = (svg: string) => {
  const { pixels } = new Resvg(svg).render();
  let lit = 0;
  for (let at = 0; at < pixels.length; at += 4) if ((pixels[at] ?? 0) > 200) lit += 1;
  return lit;
};

describe('the card as SVG', () => {
  const width = facesMeasure(faces)(TEXT, FONT, 0);

  it('squeezes text to the width it may take, from where it starts', () => {
    expect(placed(width / 2)).toEqual({ squeeze: expect.closeTo(0.5, 2), left: 500 });
  });

  it('leaves text that fits unsqueezed', () => {
    expect(placed(width * 2)).toEqual({ squeeze: 1, left: 500 });
  });

  it('sets all its text, the stamp’s ring too, as outlines, so it reads the same wherever it is drawn', () => {
    const svg = svgOf(
      { kind: 'text', text: TEXT, x: 0, y: 50, font: FONT, colour: '#fff', spacing: 0 },
      { kind: 'stamp', x: 100, y: 100, size: 160, year: '2026' },
    );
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

  it('wears the stamp’s ink in specks, as a rubber stamp’s is', () => {
    const svg = svgOf({ kind: 'stamp', x: 100, y: 100, size: 200, year: '2026' });
    expect(svg).toContain(STAMP_WEAR);
    const unworn = svg.replace(STAMP_WEAR, '');
    expect(inked(svg)).toBeGreaterThan(0);
    expect(inked(svg)).toBeLessThan(inked(unworn) * 0.95);
  });
});
