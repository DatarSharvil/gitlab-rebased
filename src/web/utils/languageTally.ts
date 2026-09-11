import { extensionOf } from '~/shared/fileExtension';
import { type Language, languageOf } from '../figures/languages';

/**
 * The one field a language is tallied off. Stated as what this reads rather than as the published
 * schema, so a whole merge request satisfies it and a projection down to it satisfies it too.
 */
export interface LanguageSource {
  diffStats: { path: string; additions: number; deletions: number }[];
}

export interface LanguageTally extends Language {
  files: number;
  lines: number;
}

/**
 * Files touched and lines changed per language across the merge requests given, commonest first.
 * Every figure is counted off itemised content, so the records handed in are public ones.
 *
 * The path is read by `extensionOf` rather than taken apart here, so this and the extension tally
 * beside it attribute the same file to the same language.
 */
export const languageTally = (mergeRequests: readonly LanguageSource[]): LanguageTally[] => {
  const totals = new Map<string, LanguageTally>();

  for (const mergeRequest of mergeRequests) {
    for (const diff of mergeRequest.diffStats) {
      const { name, color } = languageOf(extensionOf(diff.path));
      const current = totals.get(name) ?? { name, color, files: 0, lines: 0 };
      totals.set(name, current);
      current.files += 1;
      current.lines += diff.additions + diff.deletions;
    }
  }

  return [...totals.values()].sort((a, b) => b.files - a.files);
};
