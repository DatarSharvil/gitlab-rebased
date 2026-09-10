import { describe, expect, it } from 'vitest';
import { carried, publishedCorpus as corpus } from '../node/testing/corpus';
import { codeTimelineSources, directorySources, fileTypeSources } from './codeSources';
import { fileTypeTally } from './fileTypeTally';
import { itemised, population } from './population';

const FAMILIES = ['assigned_merge_requests', 'authored_merge_requests', 'reviewed_merge_requests'] as const;

// Each reading below claims to reach no private record. On a corpus with no private record to
// reach, that claim costs nothing and holds anyway.
it('has private merge requests in every family, so reaching none of them is a claim worth making', () => {
  for (const family of FAMILIES) {
    expect(corpus[family].privateMergeRequests.length).toBeGreaterThan(0);
  }
});

describe.each([
  ['fileTypeSources', fileTypeSources, ['diffStats', 'fileTypeCounts', 'projectFullPath']],
  ['directorySources', directorySources, ['diffStats', 'projectFullPath']],
  [
    'codeTimelineSources',
    codeTimelineSources,
    ['mergedAt', 'milestone', 'projectFullPath', 'totalLinesAdded', 'totalLinesDeleted'],
  ],
] as const)('%s', (_name, reading, expected) => {
  it('carries the fields the island reads and no other, across all three families', () => {
    const sources = reading(corpus);

    expect(carried(sources.publicAssignedMergeRequests)).toEqual(expected);
    expect(carried(sources.publicAuthoredMergeRequests)).toEqual(expected);
    expect(carried(sources.publicReviewedMergeRequests)).toEqual(expected);
  });

  // Public bucket in and public bucket out: a private record has none of the itemised content
  // these islands sum, and a bucket that reaches an island with no reader is published for nothing.
  it('keeps every public record of each family, and reaches no private one', () => {
    const sources = reading(corpus);

    for (const [family, projected] of [
      [corpus.assigned_merge_requests, sources.publicAssignedMergeRequests],
      [corpus.authored_merge_requests, sources.publicAuthoredMergeRequests],
      [corpus.reviewed_merge_requests, sources.publicReviewedMergeRequests],
    ] as const) {
      expect(projected).toHaveLength(itemised(family).length);
      expect(projected.length).toBeLessThan(population(family).length);
    }
  });
});

describe('fileTypeSources', () => {
  it('leaves every file-type tally unchanged, so no figure moves', () => {
    const sources = fileTypeSources(corpus);

    expect(fileTypeTally(sources.publicAuthoredMergeRequests)).toEqual(
      fileTypeTally(itemised(corpus.authored_merge_requests)),
    );
    expect(fileTypeTally(sources.publicReviewedMergeRequests)).toEqual(
      fileTypeTally(itemised(corpus.reviewed_merge_requests)),
    );
    expect(fileTypeTally(sources.publicAssignedMergeRequests)).toEqual(
      fileTypeTally(itemised(corpus.assigned_merge_requests)),
    );
  });
});
