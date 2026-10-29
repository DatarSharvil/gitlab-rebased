import { describe, expect, it } from 'vitest';
import { builderScene, scenePaths } from './builderScene';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { type Measure, type RoadCardDraw, roadCardDrawing, roadCardLandscape } from './roadCardCanvas';
import { CARD_SQUARE, roadCard } from './yourCardFrame';

const measure: Measure = (text, font) => text.length * font.size * 0.6;
const textsOf = (draws: readonly RoadCardDraw[]) => draws.flatMap((draw) => (draw.kind === 'text' ? [draw.text] : []));

describe('the road card’s image', () => {
  const card = roadCard(FIXTURES.guardian.figures, 'priya.raman', '2026');
  const drawing = roadCardDrawing(card, '2026', measure);

  it('writes what the card on screen says: edition, handle, KPI, title, stats and serial', () => {
    const texts = textsOf(drawing.draws);
    expect(texts).toEqual(
      expect.arrayContaining([
        card.edition.toUpperCase(),
        '@PRIYA.RAMAN',
        card.digits,
        card.serial,
        ...(card.kpi ? [card.kpi.figure, card.kpi.label.toUpperCase()] : []),
        ...(card.title ? [card.title.toUpperCase()] : []),
        ...card.stats.flatMap(({ value, label }) => [value.toUpperCase(), label.toUpperCase()]),
      ]),
    );
  });

  it('outlines the handle, as the card on screen does', () => {
    const handle = drawing.draws.find((draw) => draw.kind === 'text' && draw.text === '@PRIYA.RAMAN');
    expect(handle).toMatchObject({ outline: expect.any(Number) });
  });

  it('paints every pixel of the builder scene and every bar of the barcode', () => {
    const paths = drawing.draws.filter((draw) => draw.kind === 'path').map((draw) => draw.d);
    expect(paths).toEqual(expect.arrayContaining(card.scene.map(({ d }) => d)));
    const bars = drawing.draws.filter((draw) => draw.kind === 'rect' && draw.fill === '#fff');
    expect(bars.length).toBeGreaterThanOrEqual(card.bars.length);
  });

  it('frames the card on the story’s ground, the tab inside the margin', () => {
    const [body] = drawing.draws;
    expect(body).toMatchObject({ kind: 'card', width: 840 });
    expect(drawing.width).toBe(840 + 2 * 72);
    for (const draw of drawing.draws) {
      if (draw.kind !== 'rect') continue;
      expect(draw.x).toBeGreaterThanOrEqual(0);
      expect(draw.x + draw.width).toBeLessThanOrEqual(drawing.width);
      expect(draw.y + draw.height).toBeLessThanOrEqual(drawing.height);
    }
  });

  it('leaves out the title, KPI and stats a year without them doesn’t have, and grows shorter for it', () => {
    const bare = roadCard(EDGE_CASES.nothingMerged, 'priya.raman', '2026');
    const plain = roadCardDrawing(bare, '2026', measure);
    if (!bare.title) expect(textsOf(plain.draws)).not.toContain(card.title?.toUpperCase());
    expect(plain.height).toBeLessThanOrEqual(drawing.height);
  });
});

describe('the road card on its side', () => {
  const card = roadCard(FIXTURES.guardian.figures, 'priya.raman', '2026');
  const drawing = roadCardLandscape(card, '2026', measure, 1200, 630);

  it('says what the card standing up says', () => {
    const upright = roadCardDrawing(card, '2026', measure);
    expect(textsOf(drawing.draws).sort()).toEqual(textsOf(upright.draws).sort());
  });

  it('fills the size it is asked for, everything inside it', () => {
    expect([drawing.width, drawing.height]).toEqual([1200, 630]);
    for (const draw of drawing.draws) {
      if (draw.kind !== 'rect' && draw.kind !== 'card') continue;
      expect(draw.x).toBeGreaterThanOrEqual(0);
      expect(draw.y).toBeGreaterThanOrEqual(0);
      expect(draw.x + draw.width).toBeLessThanOrEqual(1200);
      expect(draw.y + draw.height).toBeLessThanOrEqual(630);
    }
  });

  it('draws the archetype’s scene square, left of everything it writes', () => {
    const square = scenePaths(builderScene('guardian'), CARD_SQUARE).map(({ d }) => d);
    const painted = drawing.draws.filter((draw) => draw.kind === 'path' && square.includes(draw.d));
    expect(painted).toHaveLength(square.length);
    expect(CARD_SQUARE.width).toBe(CARD_SQUARE.height);
    const sceneRight = Math.max(
      ...drawing.draws.flatMap((draw) =>
        draw.kind === 'rect' && draw.fill !== '#fff' && draw.width === draw.height ? [draw.x + draw.width] : [],
      ),
    );
    const handle = drawing.draws.find((draw) => draw.kind === 'text' && draw.text === '@PRIYA.RAMAN');
    expect(handle?.kind === 'text' && handle.x).toBeGreaterThan(sceneRight);
  });
});
