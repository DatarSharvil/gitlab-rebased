import { describe, expect, it } from 'vitest';
import { type ShareCardFigures, shareCardOf } from '../../figures/shareCard';
import { FIXTURE_YEAR, FIXTURES, linesWithheld, type StoryFixture } from '../../index/figureFixtures';
import { renderCardImage, renderCardSvg, renderShareCard, shareCardAssets } from './renderShareCard';
import { cardImageSvg, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, shareCardSvg } from './shareCard';

const cardOf = ({ subject, figures }: StoryFixture): ShareCardFigures => shareCardOf(figures, subject, FIXTURE_YEAR);

const assets = await shareCardAssets();
const GUARDIAN = cardOf(FIXTURES.guardian);
const sizeOf = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

describe('shareCard', () => {
  it('lays the card on its side, at the size a link preview asks for', () => {
    expect(shareCardSvg(GUARDIAN, assets)).toContain(`width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}"`);
  });

  it('sets its text as outlines, so it reads the same wherever it is drawn', () => {
    expect(shareCardSvg(GUARDIAN, assets)).not.toMatch(/<text\b/);
    expect(cardImageSvg(GUARDIAN, assets)).not.toMatch(/<text\b/);
  });

  it('lays the card’s art panel on the archetype’s material, so two archetypes draw two cards', () => {
    expect(cardImageSvg(cardOf(FIXTURES.mentor), assets)).not.toBe(cardImageSvg(cardOf(FIXTURES.engine), assets));
  });

  it('draws the archetype of a run that withheld the line counts', () => {
    const withheld = cardOf(linesWithheld(FIXTURES.guardian));

    expect(withheld.card.archetype).toBe('guardian');
    expect(shareCardSvg(withheld, assets)).toContain('<svg');
  });

  it('renders the link preview as an image 1200 by 630', async () => {
    expect(sizeOf(await renderShareCard(cardOf(FIXTURES.maximum)))).toEqual([1200, 630]);
  });

  it('serves the shared card as an SVG that asks for nothing outside itself', async () => {
    const svg = await renderCardSvg(GUARDIAN);

    expect(svg).toMatch(/^<svg\b/);
    expect(svg).not.toMatch(/(?:href|src)="(?!data:|#)/);
    expect(svg).not.toContain('@font-face');
  });

  it('renders the shared card at twice its size, 1800 by 2480', async () => {
    expect(sizeOf(await renderCardImage(cardOf(FIXTURES.maximum)))).toEqual([1800, 2480]);
  });
});
