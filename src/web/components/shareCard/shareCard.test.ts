import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import type { ShareCardFigures } from '../../figures/shareCard';
import { type CardNode, shareCard, shareCardCount, shareCardHours, shareCardSvg } from './shareCard';

const FIGURES: ShareCardFigures = {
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

describe('shareCardHours', () => {
  it('writes hours below two days, days from there, and a dash with nothing merged', () => {
    expect(shareCardHours(31)).toBe('31h');
    expect(shareCardHours(211)).toBe('9d');
    expect(shareCardHours(null)).toBe('–');
  });
});

describe('shareCard', () => {
  it('carries the subject, the year, the personality and every figure', () => {
    expect(textOf(shareCard(FIGURES))).toEqual([
      'GitLab Rebased 2026',
      '@reader',
      'The Guardian',
      '39',
      'Merge requests',
      '103',
      'Reviews',
      '241',
      'Comments',
      '14',
      'Day streak',
      '31h',
      'Avg. to merge',
    ]);
  });

  it('leaves the personality out when it was withheld, rather than naming one', () => {
    expect(textOf(shareCard({ ...FIGURES, archetype: null }))).not.toContain('The Guardian');
  });

  it('lays out as an image the size a link preview asks for', async () => {
    const font = await readFile('src/web/assets/fonts/GitLabSans-Black.ttf');
    const svg = await shareCardSvg(FIGURES, font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength));

    expect(svg).toMatch(/^<svg width="1200" height="630"/);
  });
});
