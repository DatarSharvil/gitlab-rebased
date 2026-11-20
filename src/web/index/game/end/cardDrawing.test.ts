import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { artOf, bannerDrawing, cardDrawing } from './cardDrawing';
import type { Measure, Op } from './drawList';
import { endCard, sampleCard } from './endCard';

const measure: Measure = (text, font) => [...text].length * font.size * 0.6;

const texts = (ops: readonly Op[]): string[] =>
  ops.flatMap((op) => (op.kind === 'text' ? [op.text] : op.kind === 'group' ? texts(op.ops) : []));

const card = endCard(FIXTURES.guardian.figures, FIXTURES.guardian.subject.username, FIXTURE_YEAR);

describe('cardDrawing', () => {
  it('exports at twice its size, 1800 by 2480', () => {
    expect(cardDrawing(card, ['mrs'], measure, 2)).toMatchObject({ width: 1800, height: 2480 });
    expect(cardDrawing(card, ['mrs'], measure)).toMatchObject({ width: 900, height: 1240 });
  });

  it('sets the role, the handle, the serial, the year and the three picked numbers with their labels', () => {
    const written = texts(cardDrawing(card, ['mrs', 'reviews', 'days'], measure).ops).join('|');

    expect(written).toContain('Guardian');
    expect(written).toContain(card.handle);
    expect(written).toContain(`NO. ${card.serial}`);
    expect(written).toContain(`rebased ${FIXTURE_YEAR}`);
    expect(written).toContain('ARCHETYPE I / VI');
    expect(written).toContain(card.stats.mrs.toLocaleString('en-US'));
    expect(written).toContain('REVIEWS|');
    expect(written).toContain('ACTIVE DAYS');
    expect(written).not.toContain('PEOPLE YOU BUILT WITH');
  });

  it('names no archetype and draws no emblem where the year reads as none', () => {
    const none = { ...card, archetype: null, role: null };
    const written = texts(cardDrawing(none, ['mrs'], measure).ops).join('|');

    expect(written).not.toContain('ARCHETYPE');
    expect(written).not.toContain('Guardian');
    expect(written).toContain(`REBASED ${FIXTURE_YEAR}`);
    expect(artOf(none)).not.toBe(artOf(card));
  });

  it('draws a sample card with the sample record, not the reader’s', () => {
    const written = texts(cardDrawing(sampleCard(card, 'pioneer'), ['mrs'], measure).ops).join('|');

    expect(written).toContain('Pioneer');
    expect(written).toContain('@username');
    expect(written).not.toContain(card.handle);
  });
});

describe('bannerDrawing', () => {
  it('lays the same card out at the size a link preview asks for', () => {
    const banner = bannerDrawing(card, ['mrs', 'reviews', 'people'], measure);
    const written = texts(banner.ops).join('|');

    expect([banner.width, banner.height]).toEqual([1200, 630]);
    expect(written).toContain('Guardian');
    expect(written).toContain(`no. ${card.serial}`);
    expect(written).toContain('people you built with');
  });
});
