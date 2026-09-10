import { describe, expect, it } from 'vitest';
import { carried, publishedCorpus as corpus } from '../node/testing/corpus';
import { itemised, population } from './population';
import { mrCollaboratorSources, reviewCollaborationSources, socialNetworkSources } from './socialSources';

// Each reading below claims to reach no private record. On a corpus with no private record to
// reach, that claim costs nothing and holds anyway.
it('has a private record in every family the social page reads, so reaching none of them is a claim worth making', () => {
  expect(corpus.assigned_merge_requests.privateMergeRequests.length).toBeGreaterThan(0);
  expect(corpus.authored_merge_requests.privateMergeRequests.length).toBeGreaterThan(0);
  expect(corpus.reviewed_merge_requests.privateMergeRequests.length).toBeGreaterThan(0);
  expect(corpus.issues.privateIssues.length).toBeGreaterThan(0);
  expect(corpus.epics.privateEpics.length).toBeGreaterThan(0);
});

describe('socialNetworkSources', () => {
  it('carries who commented and who reviewed, and the path each is counted under', () => {
    const sources = socialNetworkSources(corpus);

    expect(carried(sources.publicAuthoredMergeRequests)).toEqual([
      'commentCounts',
      'projectFullPath',
      'reviewerUsernames',
    ]);
    expect(carried(sources.publicReviewedMergeRequests)).toEqual([
      'authorUsername',
      'commentCounts',
      'projectFullPath',
    ]);
    expect(carried(sources.publicIssueRecords)).toEqual(['commentCounts', 'projectFullPath']);
    expect(carried(sources.publicEpicRecords)).toEqual(['commentCounts', 'groupFullPath']);
  });

  it('keeps every public record of each family, and reaches no private one', () => {
    const sources = socialNetworkSources(corpus);

    expect(sources.publicAuthoredMergeRequests).toHaveLength(itemised(corpus.authored_merge_requests).length);
    expect(sources.publicReviewedMergeRequests).toHaveLength(itemised(corpus.reviewed_merge_requests).length);
    expect(sources.publicIssueRecords).toHaveLength(itemised(corpus.issues).length);
    expect(sources.publicEpicRecords).toHaveLength(itemised(corpus.epics).length);

    expect(sources.publicAuthoredMergeRequests.length).toBeLessThan(population(corpus.authored_merge_requests).length);
    expect(sources.publicIssueRecords.length).toBeLessThan(population(corpus.issues).length);
  });
});

// Both islands read a commit author themselves; the rest is what the `MergeRequestList` they nest
// renders.
const COLLABORATOR_FIELDS = [
  'authorUsername',
  'commitCounts',
  'mergedAt',
  'title',
  'totalLinesAdded',
  'totalLinesDeleted',
  'webUrl',
];

describe('mrCollaboratorSources', () => {
  it('carries the commit authors and the fields the nested list renders, across all three families', () => {
    const sources = mrCollaboratorSources(corpus);

    expect(carried(sources.publicAssignedMergeRequests)).toEqual(COLLABORATOR_FIELDS);
    expect(carried(sources.publicAuthoredMergeRequests)).toEqual(COLLABORATOR_FIELDS);
    expect(carried(sources.publicReviewedMergeRequests)).toEqual(COLLABORATOR_FIELDS);
  });

  it('keeps every public record of each family, and reaches no private one', () => {
    const sources = mrCollaboratorSources(corpus);

    expect(sources.publicAssignedMergeRequests).toHaveLength(itemised(corpus.assigned_merge_requests).length);
    expect(sources.publicAuthoredMergeRequests).toHaveLength(itemised(corpus.authored_merge_requests).length);
    expect(sources.publicReviewedMergeRequests).toHaveLength(itemised(corpus.reviewed_merge_requests).length);

    expect(sources.publicAuthoredMergeRequests.length).toBeLessThan(population(corpus.authored_merge_requests).length);
  });

  // The island groups by pushing records into a collaborator's list and asking whether one is
  // already there, which compares by reference. Projected twice, the same merge request would be
  // two objects and every group would list it twice.
  it('projects each record once, so a grouping that compares by reference still holds', () => {
    const sources = mrCollaboratorSources(corpus);

    expect(sources.publicAuthoredMergeRequests[0]).toBe(sources.publicAuthoredMergeRequests[0]);
    expect(new Set(sources.publicAuthoredMergeRequests).size).toBe(sources.publicAuthoredMergeRequests.length);
  });
});

describe('reviewCollaborationSources', () => {
  it('carries the project a review is grouped under, beside the collaborator fields', () => {
    expect(carried(reviewCollaborationSources(corpus).publicReviewedMergeRequests)).toEqual(
      [...COLLABORATOR_FIELDS, 'projectFullPath', 'projectId', 'projectName'].sort(),
    );
  });

  it('keeps every public reviewed merge request, and reaches no private one', () => {
    const projected = reviewCollaborationSources(corpus).publicReviewedMergeRequests;

    expect(projected).toHaveLength(itemised(corpus.reviewed_merge_requests).length);
    expect(projected.length).toBeLessThan(population(corpus.reviewed_merge_requests).length);
  });
});
