export interface DirectorySource {
  diffStats: { path: string; additions: number; deletions: number }[];
}

export interface DirectoryTotals {
  directory: string;
  count: number;
  additions: number;
  deletions: number;
  impact: number;
}

export interface DirectoryImpact {
  directories: DirectoryTotals[];
  root: DirectoryTotals;
}

const ROOT = '/';

const empty = (directory: string): DirectoryTotals => ({
  directory,
  count: 0,
  additions: 0,
  deletions: 0,
  impact: 0,
});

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
    // The root is every project at once, so as a tile it would scale every other one against it.
    directories: [...totals.values()].filter((entry) => entry.directory !== ROOT).sort((a, b) => b.impact - a.impact),
    root: totals.get(ROOT) ?? empty(ROOT),
  };
};
