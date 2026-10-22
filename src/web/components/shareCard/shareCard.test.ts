import { describe, expect, it } from 'vitest';
import type { ShareCardFigures } from '../../figures/shareCard';
import { shareCardAssets } from './renderShareCard';
import { type CardNode, shareCard, shareCardCount, shareCardDays, shareCardHours, shareCardSvg } from './shareCard';

const FIGURES_ON_CARD: ShareCardFigures = {
  username: 'reader',
  year: '2026',
  archetype: 'The Guardian',
  mergeRequests: 39,
  reviews: 103,
  comments: 241,
  longestStreakDays: 14,
  averageMergeHours: 31,
};

const textOf = (node: CardNode | string): string[] => {
  if (typeof node === 'string') return [node];
  const { children } = node.props;
  if (children === undefined) return [];
  return (Array.isArray(children) ? children : [children]).flatMap(textOf);
};

describe('shareCardCount', () => {
  it('writes a count in full below ten thousand and compact above', () => {
    expect(shareCardCount(0)).toBe('0');
    expect(shareCardCount(9999)).toBe('9,999');
    expect(shareCardCount(12_345)).toBe('12.3K');
    expect(shareCardCount(1_000_000)).toBe('1M');
  });
});

describe('shareCardDays', () => {
  it('writes one day as one, and every other count as days', () => {
    expect(shareCardDays(1)).toBe('1 day');
    expect(shareCardDays(0)).toBe('0 days');
    expect(shareCardDays(17)).toBe('17 days');
  });
});

describe('shareCardHours', () => {
  it('writes hours below two days, days from there, and a dash with nothing merged', () => {
    expect(shareCardHours(31)).toBe('31h');
    expect(shareCardHours(211)).toBe('9 days');
    expect(shareCardHours(null)).toBe('–');
  });
});

describe('shareCard', () => {
  it('carries the personality, the year, the subject and every figure', () => {
    expect(textOf(shareCard(FIGURES_ON_CARD))).toEqual([
      'The Guardian',
      'GITLAB REBASED 2026',
      '@reader',
      'THE GUARDIAN',
      '39',
      'Merge requests',
      '103',
      'Reviews',
      '241',
      'Comments',
      '14 days',
      'Longest streak',
      '31h',
      'Average merge time',
    ]);
  });

  it('leaves the personality out when it was withheld, rather than naming one', () => {
    const text = textOf(shareCard({ ...FIGURES_ON_CARD, archetype: null }));

    expect(text).not.toContain('THE GUARDIAN');
  });

  it('lays out as an image the size a link preview asks for', async () => {
    const svg = await shareCardSvg(FIGURES_ON_CARD, await shareCardAssets());

    expect(svg).toMatch(/^<svg width="1200" height="630"/);
  });
});
