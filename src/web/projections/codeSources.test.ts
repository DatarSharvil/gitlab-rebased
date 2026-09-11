import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { carried } from '../testing/carried';
import { dailyLines, milestoneLines, withoutMilestone } from '../utils/codeTimeline';
import { diffImpact, languageShare } from '../utils/diffImpact';
import { directoryImpact } from '../utils/directoryImpact';
import { fileTypeTally } from '../utils/fileTypeTally';
import { projectFilterOptions } from '../utils/projectFilter';
import { codeTimelineSources, directorySources, fileTypeSources } from './codeSources';
import { itemised, population } from './population';

const FAMILIES = ['assigned_merge_requests', 'authored_merge_requests', 'reviewed_merge_requests'] as const;

/** Each family of a projection beside the whole records it was cut from, which a figure has to match. */
const cutFrom = <Projected>(sources: {
  publicAssignedMergeRequests: Projected[];
  publicAuthoredMergeRequests: Projected[];
  publicReviewedMergeRequests: Projected[];
}) =>
  [
    [sources.publicAssignedMergeRequests, itemised(corpus.assigned_merge_requests)],
    [sources.publicAuthoredMergeRequests, itemised(corpus.authored_merge_requests)],
    [sources.publicReviewedMergeRequests, itemised(corpus.reviewed_merge_requests)],
  ] as const;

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

  // Every island above the chart offers the same dropdown, and a projection that dropped the path
  // would empty it without emptying the chart under it.
  it('leaves the project filter offering the same paths', () => {
    const sources = reading(corpus);
    const offered = projectFilterOptions(itemised(corpus.authored_merge_requests));

    expect(projectFilterOptions(sources.publicAuthoredMergeRequests)).toEqual(offered);
    expect(offered.length).toBeGreaterThan(1);
  });
});

// A projection is pinned by the field list above and by the figures below: the list says what the
// island is handed, and these say the island still reads all of it. Each closes with a figure the
// corpus makes something of, so a reading nothing is counted off cannot pass by agreeing on zero.

describe('fileTypeSources', () => {
  it('leaves the file-type tally, the diff totals and the language bar unchanged, so no figure moves', () => {
    for (const [projected, whole] of cutFrom(fileTypeSources(corpus))) {
      expect(fileTypeTally(projected)).toEqual(fileTypeTally(whole));
      expect(diffImpact(projected)).toEqual(diffImpact(whole));
      expect(languageShare(fileTypeTally(projected))).toEqual(languageShare(fileTypeTally(whole)));
    }

    expect(diffImpact(itemised(corpus.authored_merge_requests)).total).toBeGreaterThan(0);
  });
});

describe('directorySources', () => {
  it('leaves every directory’s impact unchanged, so no tile moves', () => {
    for (const [projected, whole] of cutFrom(directorySources(corpus))) {
      expect(directoryImpact(projected)).toEqual(directoryImpact(whole));
    }

    expect(directoryImpact(itemised(corpus.authored_merge_requests)).directories.length).toBeGreaterThan(0);
  });
});

describe('codeTimelineSources', () => {
  it('leaves both series and the note under them unchanged, so no point moves', () => {
    for (const [projected, whole] of cutFrom(codeTimelineSources(corpus))) {
      expect(dailyLines(projected)).toEqual(dailyLines(whole));
      expect(milestoneLines(projected)).toEqual(milestoneLines(whole));
      expect(withoutMilestone(projected)).toBe(withoutMilestone(whole));
    }

    const whole = itemised(corpus.authored_merge_requests);
    expect(dailyLines(whole).length).toBeGreaterThan(0);
    expect(milestoneLines(whole).length).toBeGreaterThan(0);
    expect(withoutMilestone(whole)).toBeGreaterThan(0);
  });
});
