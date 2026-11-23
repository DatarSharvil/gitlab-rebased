import { extensionOf } from '~/shared/fileExtension';
import { type Language, languageOf } from '../../figures/languages';
import { percentageOf } from '../../figures/percentage';

export interface LanguageSource {
  diffStats: { path: string; additions: number; deletions: number }[];
}

export interface LanguageTally extends Language {
  files: number;
  additions: number;
  deletions: number;
  lines: number;
  share: number;
}

export const languageTally = (
  mergeRequests: readonly LanguageSource[],
): { files: number; languages: LanguageTally[] } => {
  const totals = new Map<string, Omit<LanguageTally, 'share'>>();
  let files = 0;

  for (const mergeRequest of mergeRequests) {
    for (const diff of mergeRequest.diffStats) {
      const { name, color } = languageOf(extensionOf(diff.path));
      const current = totals.get(name) ?? { name, color, files: 0, additions: 0, deletions: 0, lines: 0 };
      totals.set(name, current);
      current.files += 1;
      current.additions += diff.additions;
      current.deletions += diff.deletions;
      current.lines += diff.additions + diff.deletions;
      files += 1;
    }
  }

  return {
    files,
    languages: [...totals.values()]
      .map((tally) => ({ ...tally, share: percentageOf(tally.files, files) }))
      .sort((a, b) => b.files - a.files),
  };
};
