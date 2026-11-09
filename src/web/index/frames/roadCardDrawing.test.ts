import { describe, expect, it } from 'vitest';
import { FIXTURES, linesWithheld } from '../figureFixtures';
import { emblemArt } from './emblems';
import { type RoadCardDraw, type RoadCardDrawing, roadCardDrawing, roadCardLandscape } from './roadCardDrawing';
import { roadCard, TANUKI_PATH } from './yourCardFrame';

const textsOf = (draws: readonly RoadCardDraw[]) => draws.flatMap((draw) => (draw.kind === 'text' ? [draw.text] : []));
const pathsOf = (draws: readonly RoadCardDraw[]) => draws.flatMap((draw) => (draw.kind === 'path' ? [draw.d] : []));

const guardian = roadCard(FIXTURES.guardian.figures, 'priya.raman');
const withheld = roadCard(linesWithheld(FIXTURES.guardian).figures, 'priya.raman');

const insideOf = ({ width, height, draws }: RoadCardDrawing) => {
  for (const draw of draws) {
    if (draw.kind !== 'rect') continue;
    expect(draw.x).toBeGreaterThanOrEqual(0);
    expect(draw.y).toBeGreaterThanOrEqual(0);
    expect(draw.x + draw.width).toBeLessThanOrEqual(width);
    expect(draw.y + draw.height).toBeLessThanOrEqual(height);
  }
};

const columnsOf = (drawing: RoadCardDrawing) =>
  new Set(
    drawing.draws.flatMap((draw) =>
      draw.kind === 'text' && guardian.stats.some(({ value }) => value === draw.text) ? [Math.round(draw.x)] : [],
    ),
  ).size;

describe.each([
  ['standing up, as the share image', (card: typeof guardian) => roadCardDrawing(card), 3],
  ['on its side, as the link preview', (card: typeof guardian) => roadCardLandscape(card, 1200, 630), 2],
])('the card %s', (_, draw, columns) => {
  const drawing = draw(guardian);

  it('writes the handle, the archetype and every cell of the grid, and no team or role', () => {
    expect(textsOf(drawing.draws)).toEqual([
      'BUILDER',
      '@priya.raman',
      'THE GUARDIAN',
      ...guardian.stats.flatMap(({ value, label }) => [value, label]),
    ]);
  });

  it(`lays the grid out ${columns} cells across`, () => {
    expect(columnsOf(drawing)).toBe(columns);
  });

  it('draws the archetype’s emblem as the story finished it, with nothing stamped over it', () => {
    expect(pathsOf(drawing.draws)).toEqual(expect.arrayContaining(emblemArt('guardian').map(({ d }) => d)));
    expect(new Set(drawing.draws.map(({ kind }) => kind))).toEqual(new Set(['rect', 'text', 'path']));
  });

  it('gives the handle the full width the archetype has', () => {
    const fitOf = (text: string) => drawing.draws.find((draw) => draw.kind === 'text' && draw.text === text);
    const [handle, type] = [fitOf('@priya.raman'), fitOf('THE GUARDIAN')];
    expect(handle?.kind === 'text' && handle.fit).toBe(type?.kind === 'text' && type.fit);
  });

  it('keeps everything inside the image', () => {
    insideOf(drawing);
  });

  it('draws the tanuki where an emblem would be, and no archetype, when the run withheld it', () => {
    const plain = draw(withheld);
    expect(textsOf(plain.draws)).not.toContain('THE GUARDIAN');
    expect(textsOf(plain.draws)).not.toContain('net lines');
    expect(pathsOf(plain.draws)).not.toContain(emblemArt('guardian')[0]?.d);
    expect(pathsOf(plain.draws).filter((d) => d === TANUKI_PATH)).toHaveLength(2);
    insideOf(plain);
  });
});

describe('the card on its side', () => {
  it('fills the size a link preview asks for, the emblem left of everything it writes', () => {
    const drawing = roadCardLandscape(guardian, 1200, 630);
    expect([drawing.width, drawing.height]).toEqual([1200, 630]);
    const emblem = drawing.draws.find((draw) => draw.kind === 'path' && draw.d === emblemArt('guardian')[1]?.d);
    const leftmost = Math.min(
      ...drawing.draws.flatMap((draw) => (draw.kind === 'text' && draw.text !== 'BUILDER' ? [draw.x] : [])),
    );
    expect(emblem?.kind === 'path' && emblem.x).toBeLessThan(leftmost);
  });
});
