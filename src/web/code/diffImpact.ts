import { percentageOf } from '../figures/percentage';
import type { FileTypeTally } from './fileTypeTally';

export interface DiffSource {
  diffStats: { additions: number; deletions: number }[];
}

export interface DiffImpact {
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

export interface LanguageBand {
  language: string;
  color: string;
  share: number;
  offset: number;
}

export const languageShare = (tally: readonly FileTypeTally[]): LanguageBand[] => {
  const changed = tally.reduce((lines, stat) => lines + stat.total, 0);
  const ranked = tally
    .map((stat) => ({ language: stat.language, color: stat.color, share: percentageOf(stat.total, changed) }))
    .sort((a, b) => b.share - a.share);

  const bands: LanguageBand[] = [];
  // Unrounded, so the last band ends where the bar does rather than where the roundings added up to.
  let offset = 0;
  for (const band of ranked) {
    bands.push({ ...band, offset });
    offset += band.share;
  }

  return bands;
};
