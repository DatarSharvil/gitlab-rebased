import { describe, expect, it } from 'vitest';
import type { LanguageTally } from '../figures/languageTally';
import { diffImpact, languageShare } from './diffImpact';

const tallied = (name: string, lines: number): LanguageTally => ({
  name,
  color: '#000000',
  files: 1,
  additions: lines,
  deletions: 0,
  lines,
});

describe('diffImpact', () => {
  it('sums every diff of every merge request it is given', () => {
    const impact = diffImpact([
      {
        diffStats: [
          { additions: 10, deletions: 2 },
          { additions: 5, deletions: 3 },
        ],
      }, // biome-ignore format: the diffs read as a table
      { diffStats: [{ additions: 1, deletions: 4 }] },
    ]);

    expect(impact).toEqual({ additions: 16, deletions: 9, total: 25, additionShare: (16 / 25) * 100 });
  });

  it('reports no churn ratio over an empty population', () => {
    expect(diffImpact([])).toEqual({ additions: 0, deletions: 0, total: 0, additionShare: 0 });
  });
});

describe('languageShare', () => {
  it('gives each language its share of every line changed, widest band first', () => {
    expect(languageShare([tallied('Ruby', 25), tallied('TypeScript', 75)])).toEqual([
      { language: 'TypeScript', color: '#000000', share: 75, offset: 0 },
      { language: 'Ruby', color: '#000000', share: 25, offset: 75 },
    ]);
  });

  it('ranks and places the bands on the number rather than on the text they are printed as', () => {
    const bands = languageShare([tallied('Ruby', 1), tallied('TypeScript', 2), tallied('Go', 3)]);

    expect(bands.map((band) => band.language)).toEqual(['Go', 'TypeScript', 'Ruby']);
    expect(bands.at(-1)?.offset).toBeCloseTo(100 - (1 / 6) * 100, 10);
    expect(bands.reduce((bar, band) => bar + band.share, 0)).toBeCloseTo(100, 10);
  });

  it('gives a language that changed no line a share of nothing rather than NaN', () => {
    expect(languageShare([tallied('Ruby', 0)])).toEqual([{ language: 'Ruby', color: '#000000', share: 0, offset: 0 }]);
  });
});
