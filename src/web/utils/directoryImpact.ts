/**
 * The directory treemap's figures, lifted out of the island so a test can reach them: no island is
 * mounted by any suite, so a narrowing that dropped a field a tile reads would be caught by
 * nothing otherwise.
 */

/**
 * The one field a directory's impact is summed off. Stated as what this reads rather than as the
 * published schema, so a whole merge request satisfies it and a projection down to it does too.
 */
export interface DirectorySource {
  diffStats: { path: string; additions: number; deletions: number }[];
}

/** The files touched and the lines changed under one directory. */
export interface DirectoryTotals {
  directory: string;
  count: number;
  additions: number;
  deletions: number;
  impact: number;
}

/** The tiles the treemap draws, and the root it draws none for. */
export interface DirectoryImpact {
  directories: DirectoryTotals[];
  root: DirectoryTotals;
}

/** The repository root, where a path names a file and no directory to put it under. */
const ROOT = '/';

const empty = (directory: string): DirectoryTotals => ({
  directory,
  count: 0,
  additions: 0,
  deletions: 0,
  impact: 0,
});

/**
 * Every directory anything was merged into, busiest first, and the repository root apart from
 * them. The root is every project at once rather than a place inside one, so it is a tile the
 * treemap would scale everything else against; the note under the chart reports it instead.
 */
export const directoryImpact = (mergeRequests: readonly DirectorySource[]): DirectoryImpact => {
  const totals = new Map<string, DirectoryTotals>();

  for (const mergeRequest of mergeRequests) {
    for (const diff of mergeRequest.diffStats) {
      const directory = diff.path.split('/').slice(0, -1).join('/') || ROOT;
      const current = totals.get(directory) ?? empty(directory);
      totals.set(directory, current);
      current.count += 1;
      current.additions += diff.additions;
      current.deletions += diff.deletions;
      current.impact += diff.additions + diff.deletions;
    }
  }

  return {
    directories: [...totals.values()].filter((entry) => entry.directory !== ROOT).sort((a, b) => b.impact - a.impact),
    root: totals.get(ROOT) ?? empty(ROOT),
  };
};
