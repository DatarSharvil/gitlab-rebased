import { extensionOf } from '~/shared/fileExtension';
import { type Language, languageOf } from '../../figures/languages';

export interface LanguageSource {
  diffStats: { path: string; additions: number; deletions: number }[];
}

export interface LanguageTally extends Language {
  files: number;
  additions: number;
  deletions: number;
  lines: number;
}

export const languageTally = (mergeRequests: readonly LanguageSource[]): LanguageTally[] => {
  const totals = new Map<string, LanguageTally>();

  for (const mergeRequest of mergeRequests) {
    for (const diff of mergeRequest.diffStats) {
      const { name, color } = languageOf(extensionOf(diff.path));
      const current = totals.get(name) ?? { name, color, files: 0, additions: 0, deletions: 0, lines: 0 };
      totals.set(name, current);
      current.files += 1;
      current.additions += diff.additions;
      current.deletions += diff.deletions;
      current.lines += diff.additions + diff.deletions;
    }
  }

  return [...totals.values()].sort((a, b) => b.files - a.files);
};
