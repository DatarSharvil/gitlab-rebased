import { describe, expect, it } from 'vitest';
import { diffImpact, languageShare } from './diffImpact';
import type { FileTypeTally } from './fileTypeTally';

const tallied = (language: string, total: number): FileTypeTally => ({
  extension: `.${language}`,
  count: 1,
  additions: total,
  deletions: 0,
  total,
  additionShare: 100,
  language,
  color: '#000000',
});

describe('diffImpact', () => {
  it('sums every diff of every merge request it is given', () => {
    const impact = diffImpact([
      { diffStats: [{ additions: 10, deletions: 2 }, { additions: 5, deletions: 3 }] }, // prettier-ignore
      { diffStats: [{ additions: 1, deletions: 4 }] },
    ]);

    expect(impact).toEqual({ additions: 16, deletions: 9, total: 25, additionShare: (16 / 25) * 100 });
  });

  // The churn ratio is divided by the total, and a project filter can leave no merge request at all.
  it('reports no churn ratio over an empty population', () => {
    expect(diffImpact([])).toEqual({ additions: 0, deletions: 0, total: 0, additionShare: 0 });
  });

  it('reports no churn ratio for merge requests that changed no line', () => {
    expect(diffImpact([{ diffStats: [{ additions: 0, deletions: 0 }] }]).additionShare).toBe(0);
  });
});

describe('languageShare', () => {
  it('gives each language its share of every line changed, widest band first', () => {
    expect(languageShare([tallied('Ruby', 25), tallied('TypeScript', 75)])).toEqual([
      { language: 'TypeScript', color: '#000000', share: 75, offset: 0 },
      { language: 'Ruby', color: '#000000', share: 25, offset: 75 },
    ]);
  });

  // Ranked on the text `toFixed` produced, `9.5` would sort above `80.0`, and a band placed at the
  // rounding of the ones before it would leave the bar short of its end.
  it('ranks and places the bands on the number rather than on the text they are printed as', () => {
    const bands = languageShare([tallied('Ruby', 1), tallied('TypeScript', 2), tallied('Go', 3)]);

    expect(bands.map((band) => band.language)).toEqual(['Go', 'TypeScript', 'Ruby']);
    expect(bands.at(-1)?.offset).toBeCloseTo(100 - (1 / 6) * 100, 10);
    expect(bands.reduce((bar, band) => bar + band.share, 0)).toBeCloseTo(100, 10);
  });

  it('draws no band over an empty tally', () => {
    expect(languageShare([])).toEqual([]);
  });

  it('gives a language that changed no line a share of nothing rather than NaN', () => {
    expect(languageShare([tallied('Ruby', 0)])).toEqual([{ language: 'Ruby', color: '#000000', share: 0, offset: 0 }]);
  });
});
