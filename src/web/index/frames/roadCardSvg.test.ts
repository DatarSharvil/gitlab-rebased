import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardFont, RoadCardDrawing } from './roadCardCanvas';
import { cardFaces, facesMeasure, roadCardMarkup } from './roadCardSvg';

const bytes = (name: string): ArrayBuffer => {
  const read = readFileSync(`src/web/assets/fonts/${name}`);
  return read.buffer.slice(read.byteOffset, read.byteOffset + read.byteLength);
};

const faces = cardFaces({
  sansRegular: bytes('GitLabSans-Regular.ttf'),
  sansSemiBold: bytes('GitLabSans-SemiBold.ttf'),
  monoRegular: bytes('GitLabMono-Regular.ttf'),
});

const FONT: CardFont = { family: 'sans', weight: 700, size: 40 };
const TEXT = 'A HANDLE TOO LONG FOR ITS ROOM';

const placed = (align: 'left' | 'center' | 'right', fit?: number) => {
  const drawing: RoadCardDrawing = {
    width: 1000,
    height: 100,
    draws: [{ kind: 'text', text: TEXT, x: 500, y: 50, font: FONT, colour: '#fff', spacing: 0, align, fit }],
  };
  const [, squeeze, left] = /matrix\(([\d.]+) 0 0 1 ([\d.-]+) 0\)/.exec(roadCardMarkup(drawing, faces)) ?? [];
  return { squeeze: Number(squeeze), left: Number(left) };
};

describe('the road card as SVG', () => {
  const width = facesMeasure(faces)(TEXT, FONT, 0);

  it('aligns text by the width it is drawn at, squeezed to fit or not', () => {
    const fit = width / 2;
    expect(placed('center', fit)).toEqual({ squeeze: expect.closeTo(0.5, 2), left: expect.closeTo(500 - fit / 2, 1) });
    expect(placed('right', fit).left).toBeCloseTo(500 - fit, 1);
    expect(placed('left', fit).left).toBeCloseTo(500, 1);
  });

  it('leaves text that fits unsqueezed', () => {
    expect(placed('center', width * 2)).toEqual({ squeeze: 1, left: expect.closeTo(500 - width / 2, 1) });
  });
});
