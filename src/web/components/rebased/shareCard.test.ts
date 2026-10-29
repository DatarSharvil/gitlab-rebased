import { describe, expect, it } from 'vitest';
import { type ShareCardFigures, shareCardOf } from '../../figures/shareCard';
import { builderScene, scenePaths } from '../../index/frames/builderScene';
import { FIXTURE_YEAR, FIXTURES, linesWithheld, type StoryFixture } from '../../index/frames/figureFixtures';
import { CARD_SQUARE, TANUKI_PATH } from '../../index/frames/yourCardFrame';
import { renderShareCard, shareCardAssets } from './renderShareCard';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, shareCardSvg } from './shareCard';

const cardOf = ({ subject, figures }: StoryFixture): ShareCardFigures =>
  shareCardOf(figures, subject.username, FIXTURE_YEAR);

const assets = await shareCardAssets();
const GUARDIAN = cardOf(FIXTURES.guardian);

describe('shareCard', () => {
  it('lays the card on screen out on its side, its scene square, at the size a link preview asks for', () => {
    const svg = shareCardSvg(GUARDIAN, assets);

    expect(svg).toContain(`width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}"`);
    expect(svg).toContain(TANUKI_PATH);
    for (const { d } of scenePaths(builderScene('guardian'), CARD_SQUARE)) expect(svg).toContain(d);
  });

  it('sets its text as outlines, so it reads the same wherever it is drawn', () => {
    expect(shareCardSvg(GUARDIAN, assets)).not.toMatch(/<text\b/);
  });

  it('draws a shorter card for a year without an archetype, and still fits it', () => {
    const withheld = cardOf(linesWithheld(FIXTURES.guardian));

    expect(withheld.card.title).toBeUndefined();
    expect(shareCardSvg(withheld, assets)).not.toEqual(shareCardSvg(GUARDIAN, assets));
  });

  it('renders as an image the size a link preview asks for', async () => {
    const png = await renderShareCard(cardOf(FIXTURES.maximum));

    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
