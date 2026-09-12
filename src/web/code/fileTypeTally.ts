import { extensionOf } from '~/shared/fileExtension';
import { languageOf } from '../figures/languages';
import { percentageOf } from '../figures/percentage';

/**
 * The two fields a file-type tally is counted off, and no other. Stated as what this reads rather
 * than as the published schema, so a whole merge request satisfies it and a projection down to
 * these two satisfies it too — which is what lets a page hand an island the fields it reads.
 */
export interface FileTypeSource {
  fileTypeCounts: { extension: string; count: number }[];
  diffStats: { path: string; additions: number; deletions: number }[];
}

interface ExtensionTotals {
  extension: string;
  count: number;
  additions: number;
  deletions: number;
}

export interface FileTypeTally extends ExtensionTotals {
  language: string;
  color: string;
  /** Every line changed under this extension, which is what its readers add up and divide by. */
  total: number;
  /** Additions out of that total, as a percentage, and zero where nothing changed. */
  additionShare: number;
}

/**
 * Files touched and lines changed per extension across the merge requests given, commonest first,
 * under the name and colour the extension is drawn as. Every figure is a sum over itemised content,
 * so the records handed in are public ones.
 */
export const fileTypeTally = (mergeRequests: readonly FileTypeSource[]): FileTypeTally[] => {
  const stats = new Map<string, ExtensionTotals>();

  for (const mergeRequest of mergeRequests) {
    for (const fileType of mergeRequest.fileTypeCounts) {
      const current = stats.get(fileType.extension) ?? {
        extension: fileType.extension,
        count: 0,
        additions: 0,
        deletions: 0,
      };
      stats.set(fileType.extension, current);
      current.count += fileType.count;

      for (const diff of mergeRequest.diffStats) {
        if (extensionOf(diff.path) === fileType.extension) {
          current.additions += diff.additions;
          current.deletions += diff.deletions;
        }
      }
    }
  }

  return [...stats.values()]
    .map((totals) => {
      const { name, color } = languageOf(totals.extension);
      const total = totals.additions + totals.deletions;
      return { ...totals, language: name, color, total, additionShare: percentageOf(totals.additions, total) };
    })
    .sort((a, b) => b.count - a.count);
};
