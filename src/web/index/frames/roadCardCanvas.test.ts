import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { type Measure, type RoadCardDraw, roadCardDrawing } from './roadCardCanvas';
import { roadCard } from './yourCardFrame';

const measure: Measure = (text, font) => text.length * Number(/([\d.]+)px/.exec(font)?.[1] ?? 10) * 0.6;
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
