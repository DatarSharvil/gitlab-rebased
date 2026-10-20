import type { LanguageTally } from '../figures/languageTally';
import { percentageOf } from '../figures/percentage';

interface DiffSource {
  diffStats: { additions: number; deletions: number }[];
}

interface DiffImpact {
  additions: number;
  deletions: number;
  total: number;
  additionShare: number;
}

export const diffImpact = (mergeRequests: readonly DiffSource[]): DiffImpact => {
  let additions = 0;
  let deletions = 0;

  for (const mergeRequest of mergeRequests) {
    for (const diff of mergeRequest.diffStats) {
      additions += diff.additions;
      deletions += diff.deletions;
    }
  }

  const total = additions + deletions;

  return { additions, deletions, total, additionShare: percentageOf(additions, total) };
};

interface LanguageBand {
  language: string;
  color: string;
  share: number;
  offset: number;
}

export const languageShare = (tally: readonly LanguageTally[]): LanguageBand[] => {
  const changed = tally.reduce((lines, stat) => lines + stat.lines, 0);
  const ranked = tally
    .map((stat) => ({ language: stat.name, color: stat.color, share: percentageOf(stat.lines, changed) }))
    .sort((a, b) => b.share - a.share);

  const bands: LanguageBand[] = [];
  let offset = 0;
  for (const band of ranked) {
    bands.push({ ...band, offset });
    offset += band.share;
  }

  return bands;
};
