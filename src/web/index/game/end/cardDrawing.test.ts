import { describe, expect, it } from 'vitest';
import { COLLABORATION_CASES, FIXTURE_YEAR, FIXTURES, ROUTE_CASES } from '../../figureFixtures';
import { runPlan } from '../../runPlan';
import { bannerDrawing, cardDrawing, cardLabel } from './cardDrawing';
import type { Measure, Op } from './drawList';
import { sampleCard } from './endCard';

const measure: Measure = (text, font) => [...text].length * font.size * 0.6;

const texts = (ops: readonly Op[]): string[] =>
  ops.flatMap((op) => (op.kind === 'text' ? [op.text] : op.kind === 'group' ? texts(op.ops) : []));

const card = runPlan(FIXTURES.guardian.figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).card;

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

  it('draws a collaboration card’s comments, approvals and the people the reader worked with', () => {
    const designer = COLLABORATION_CASES.designer;
    const context = { reader: designer.subject, gitlabYear: FIXTURE_YEAR };
    const { card: worked, picks } = runPlan(designer.figures, context, 'collaboration');
    const banner = texts(bannerDrawing(worked, picks, measure).ops).join('|');
    const drawn = texts(cardDrawing(worked, picks, measure).ops).join('|');

    expect(banner).toContain('comments|');
    expect(banner).toContain('approvals|');
    expect(banner).toContain('people you worked with');
    expect(drawn).toContain('PEOPLE YOU WORKED WITH');
    expect(cardLabel(worked, picks)).toContain('500 comments, 80 approvals, 11 people you worked with');
  });
});

describe('the card of a private year', () => {
  const plan = runPlan(ROUTE_CASES.private.figures, { reader: ROUTE_CASES.private.subject, gitlabYear: FIXTURE_YEAR });
  const awarded = runPlan(ROUTE_CASES.privateAwarded.figures, {
    reader: ROUTE_CASES.privateAwarded.subject,
    gitlabYear: FIXTURE_YEAR,
  });

  it('draws its three facts where the numbers sit, and no number', () => {
    const written = texts(cardDrawing(plan.card, plan.picks, measure).ops);

    expect(written).toEqual(expect.arrayContaining(['Nov 2024', 'Year three', 'Private']));
    expect(written.join('|')).toContain('JOINED');
    expect(written.join('|')).toContain('THIS YEAR’S WORK');
    expect(written.join('|')).toContain('YEAR THREE ON GITLAB');
    expect(written.filter((text) => /^\d+$/.test(text))).toEqual([]);
  });

  it('draws the same facts on the link preview', () => {
    const written = texts(bannerDrawing(awarded.card, awarded.picks, measure).ops);

    expect(written).toEqual(expect.arrayContaining(['Jan 2018', 'Year nine', 'Docs hero', 'awarded']));
    expect(written.filter((text) => /^\d+$/.test(text))).toEqual([]);
  });

  it('reads its facts aloud, with no zero and the day they joined', () => {
    expect(cardLabel(plan.card, plan.picks)).toBe(
      '@noor.haddad, the Artisan, year three on gitlab. joined Nov 2024, year three on GitLab, this year’s work in private projects. since Nov 2024',
    );
  });
});
