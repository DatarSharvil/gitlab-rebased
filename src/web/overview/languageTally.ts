import { extensionOf } from '~/shared/fileExtension';
import { type Language, languageOf } from '../figures/languages';

// A read shape, not the published schema: a merge request satisfies it, and so does a projection to this field.
export interface LanguageSource {
  diffStats: { path: string; additions: number; deletions: number }[];
}

export interface LanguageTally extends Language {
  files: number;
  lines: number;
}

// Every figure is counted off itemised content, so the records handed in are public ones.
export const languageTally = (mergeRequests: readonly LanguageSource[]): LanguageTally[] => {
  const totals = new Map<string, LanguageTally>();

  for (const mergeRequest of mergeRequests) {
    for (const diff of mergeRequest.diffStats) {
      // Read by `extensionOf`, so this and the extension tally beside it attribute a file to the same language.
      const { name, color } = languageOf(extensionOf(diff.path));
      const current = totals.get(name) ?? { name, color, files: 0, lines: 0 };
      totals.set(name, current);
      current.files += 1;
      current.lines += diff.additions + diff.deletions;
    }
  }

  return [...totals.values()].sort((a, b) => b.files - a.files);
};
