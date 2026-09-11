import type { FileTypeTally } from './fileTypeTally';
import { percentageOf } from './percentage';

/**
 * The diff panel's headline figures and its language bar, lifted out of the island so a test can
 * reach them: no island is mounted by any suite, so a narrowing that dropped a field a figure
 * reads would be caught by nothing otherwise.
 */

/**
 * The one field the lines changed are summed off. Stated as what this reads rather than as the
 * published schema, so a whole merge request satisfies it and a projection down to it does too.
 */
export interface DiffSource {
  diffStats: { additions: number; deletions: number }[];
}

export interface DiffImpact {
  additions: number;
  deletions: number;
  total: number;
  /** Additions out of every line changed, as a percentage: the churn ratio across the top. */
  additionShare: number;
}

/** Every line the merge requests given changed, and how much of that was new code. */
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

/** One band of the language bar: how wide it is drawn, and how far along the bar it starts. */
export interface LanguageBand {
  language: string;
  color: string;
  share: number;
  offset: number;
}

/**
 * The language bar, widest band first. Both figures are unrounded, so the bands are ranked on the
 * share rather than on the text it is printed as, and the last one ends where the bar does rather
 * than wherever the roundings before it added up to.
 */
export const languageShare = (tally: readonly FileTypeTally[]): LanguageBand[] => {
  const changed = tally.reduce((lines, stat) => lines + stat.total, 0);
  const ranked = tally
    .map((stat) => ({ language: stat.language, color: stat.color, share: percentageOf(stat.total, changed) }))
    .sort((a, b) => b.share - a.share);

  const bands: LanguageBand[] = [];
  let offset = 0;
  for (const band of ranked) {
    bands.push({ ...band, offset });
    offset += band.share;
  }

  return bands;
};
