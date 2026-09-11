import { describe, expect, it } from 'vitest';
import { directoryImpact } from './directoryImpact';

const merged = (...paths: [string, number, number][]) => ({
  diffStats: paths.map(([path, additions, deletions]) => ({ path, additions, deletions })),
});

describe('directoryImpact', () => {
  it('credits a file to the directory it sits in, across every merge request', () => {
    const { directories } = directoryImpact([
      merged(['src/utils/a.ts', 10, 1], ['src/utils/b.ts', 5, 2]),
      merged(['src/utils/a.ts', 1, 1], ['doc/CLI.md', 3, 0]),
    ]);

    expect(directories).toEqual([
      { directory: 'src/utils', count: 3, additions: 16, deletions: 4, impact: 20 },
      { directory: 'doc', count: 1, additions: 3, deletions: 0, impact: 3 },
    ]);
  });

  it('ranks the directories by the lines changed in them, busiest first', () => {
    const { directories } = directoryImpact([merged(['a/one.ts', 1, 0], ['b/two.ts', 0, 9], ['c/three.ts', 4, 0])]);

    expect(directories.map((entry) => entry.directory)).toEqual(['b', 'c', 'a']);
  });

  // A file at the root belongs to no directory the treemap could draw a tile for, so the note
  // under the chart reports it instead — and the same walk has to produce both.
  it('counts the files at the repository root apart, and draws no tile for them', () => {
    const { directories, root } = directoryImpact([merged(['README.md', 3, 1], ['src/a.ts', 1, 1])]);

    expect(directories.map((entry) => entry.directory)).toEqual(['src']);
    expect(root).toEqual({ directory: '/', count: 1, additions: 3, deletions: 1, impact: 4 });
  });

  it('reports an empty root when every file changed was in a directory', () => {
    expect(directoryImpact([merged(['src/a.ts', 1, 1])]).root).toEqual({
      directory: '/',
      count: 0,
      additions: 0,
      deletions: 0,
      impact: 0,
    });
  });

  it('reports no directory and an empty root over an empty population', () => {
    expect(directoryImpact([])).toEqual({
      directories: [],
      root: { directory: '/', count: 0, additions: 0, deletions: 0, impact: 0 },
    });
  });
});
