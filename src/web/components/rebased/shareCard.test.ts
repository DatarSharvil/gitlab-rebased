import { describe, expect, it } from 'vitest';
import { type ShareCardFigures, shareCardOf } from '../../figures/shareCard';
import { TANUKI_PATH } from '../../index/frames/cardComposition';
import { FIXTURE_YEAR, FIXTURES, type StoryFixture, withheld } from '../../index/frames/figureFixtures';
import { shareCardAssets } from './renderShareCard';
import { artSvg, type CardNode, shareCard, shareCardSvg } from './shareCard';

const cardOf = ({ subject, figures, capabilities }: StoryFixture): ShareCardFigures =>
  shareCardOf({ ...figures, capabilities }, subject.username, FIXTURE_YEAR);

const childrenOf = (node: CardNode): (CardNode | string)[] => {
  if (node.type === 'img') return [];
  const { children } = node.props;
  if (children === undefined) return [];
  return Array.isArray(children) ? children : [children];
};

const textOf = (node: CardNode | string): string[] =>
  typeof node === 'string' ? [node] : childrenOf(node).flatMap(textOf);

const imagesOf = (node: CardNode | string): string[] => {
  if (typeof node === 'string') return [];
  if (node.type === 'img') return [node.props.src];
  return childrenOf(node).flatMap(imagesOf);
};

const GUARDIAN = cardOf(FIXTURES.guardian);

describe('shareCard', () => {
  it('carries the label, the subject, the archetype and tagline, the stats and since when', () => {
    const { face } = GUARDIAN;
    const [merged, reviews, streak] = face.stats;

    expect(textOf(shareCard(GUARDIAN))).toEqual([
      'rebased 2026',
      face.handle,
      'THE GUARDIAN',
      'PIPELINE WHISPERER',
      merged?.value,
      merged?.label,
      reviews?.value,
      reviews?.label,
      streak?.value,
      streak?.unit,
      streak?.label,
      face.since?.toUpperCase(),
    ]);
  });

  it('leaves the archetype and tagline out when they were withheld, rather than naming one', () => {
    const text = textOf(shareCard(cardOf({ ...FIXTURES.guardian, capabilities: withheld('diffStats') })));

    expect(text).not.toContain('THE GUARDIAN');
    expect(text).not.toContain('PIPELINE WHISPERER');
  });

  it('lays out without stats, and without a since date', () => {
    const text = textOf(shareCard({ ...GUARDIAN, face: { handle: '@reader', stats: [] } }));

    expect(text).toEqual(['rebased 2026', '@reader']);
  });

  it('draws the tanuki and one square per cell of the imprint on the material', () => {
    const minimum = cardOf(FIXTURES.minimum);

    expect(imagesOf(shareCard(minimum)).join('')).toContain(encodeURIComponent(TANUKI_PATH));
    expect(artSvg(minimum.art).match(/class="cell"/g)).toHaveLength(1);
    expect(artSvg({ ...minimum.art, cells: [] })).not.toContain('class="cell"');
  });

  it('lays out as an image the size a link preview asks for', async () => {
    const svg = await shareCardSvg(cardOf(FIXTURES.maximum), await shareCardAssets());

    expect(svg).toMatch(/^<svg width="1200" height="630"/);
  });
});
