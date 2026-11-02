import { describe, expect, it } from 'vitest';
import { type ShareCardFigures, shareCardOf } from '../../figures/shareCard';
import { emblemArt } from '../../index/frames/emblems';
import { FIXTURE_YEAR, FIXTURES, linesWithheld, type StoryFixture } from '../../index/frames/figureFixtures';
import { STAMP_WEAR } from '../../index/frames/yourCardFrame';
import { renderShareCard, shareCardAssets } from './renderShareCard';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, shareCardSvg } from './shareCard';

const cardOf = ({ subject, figures }: StoryFixture): ShareCardFigures =>
  shareCardOf(figures, subject.username, FIXTURE_YEAR);

const assets = await shareCardAssets();
const GUARDIAN = cardOf(FIXTURES.guardian);

describe('shareCard', () => {
  it('lays the card on its side, its emblem and stamp drawn, at the size a link preview asks for', () => {
    const svg = shareCardSvg(GUARDIAN, assets);

    expect(svg).toContain(`width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}"`);
    for (const { d } of emblemArt('guardian')) expect(svg).toContain(d);
    expect(svg).toContain(STAMP_WEAR);
  });

  it('sets its text as outlines, so it reads the same wherever it is drawn', () => {
    expect(shareCardSvg(GUARDIAN, assets)).not.toMatch(/<text\b/);
  });

  it('draws a different card for a year without an archetype', () => {
    const withheld = cardOf(linesWithheld(FIXTURES.guardian));

    expect(withheld.card.archetype).toBeNull();
    expect(shareCardSvg(withheld, assets)).not.toContain(emblemArt('guardian')[1]?.d);
  });

  it('renders as an image the size a link preview asks for', async () => {
    const png = await renderShareCard(cardOf(FIXTURES.maximum));

    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
