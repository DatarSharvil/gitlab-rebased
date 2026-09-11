import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { type InteractionSources, interactionPaths, interactions } from '../social/interactions';
import { type CommittedMergeRequest, commitCollaborators, type MergeRequestRole } from '../social/mrCollaborators';
import {
  collaborationTotals,
  largestCollaboration,
  type ProjectCollaboration,
  projectCollaborations,
} from '../social/reviewCollaborations';
import { carried } from '../testing/carried';
import { itemised, population } from './population';
import { mrCollaboratorSources, reviewCollaborationSources, socialNetworkSources } from './socialSources';

const reader = corpus.user_info.username;

/** What the page handed over before it projected: the public bucket of each family, whole. */
const whole: InteractionSources = {
  publicAuthoredMergeRequests: itemised(corpus.authored_merge_requests),
  publicReviewedMergeRequests: itemised(corpus.reviewed_merge_requests),
  publicIssueRecords: itemised(corpus.issues),
  publicEpicRecords: itemised(corpus.epics),
};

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

  // One claim per figure the projection is read for. No suite mounts the island, so a narrowing
  // that dropped a field one ranking reads would leave the other two intact and nothing to notice.
  it.each(['comments', 'reviews_received', 'reviews_given'] as const)(
    'leaves the %s ranking unchanged, so the chart reads the same',
    (activity) => {
      const filter = { dimension: 'all', path: 'all' } as const;
      const ranked = interactions(socialNetworkSources(corpus), activity, filter, reader);

      expect(ranked).toEqual(interactions(whole, activity, filter, reader));
      expect(ranked).not.toHaveLength(0);
    },
  );

  it('leaves the project select offering the same paths', () => {
    const paths = interactionPaths(socialNetworkSources(corpus), 'all');

    expect(paths).toEqual(interactionPaths(whole, 'all'));
    expect(paths.length).toBeGreaterThan(1);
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

  it('leaves the ranking, and the count the sentence above it quotes, unchanged on all three families', () => {
    const sources = mrCollaboratorSources(corpus);
    // By name, commits and how many merge requests credit them: the records themselves differ,
    // because narrowing them is what this is a test of.
    const ranking = (mergeRequests: CommittedMergeRequest[], role: MergeRequestRole) =>
      commitCollaborators(mergeRequests, reader, role).map(({ username, commitCount, mergeRequests: credited }) => [
        username,
        commitCount,
        credited.length,
      ]);

    for (const [role, projected, entire] of [
      ['assigned', sources.publicAssignedMergeRequests, itemised(corpus.assigned_merge_requests)],
      ['authored', sources.publicAuthoredMergeRequests, itemised(corpus.authored_merge_requests)],
      ['reviewed', sources.publicReviewedMergeRequests, itemised(corpus.reviewed_merge_requests)],
    ] as const) {
      expect(ranking(projected, role)).toEqual(ranking(entire, role));
      expect(ranking(projected, role)).not.toHaveLength(0);
    }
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

  it('leaves the same people grouped under the same projects, and the totals unchanged', () => {
    const projected = projectCollaborations(reviewCollaborationSources(corpus).publicReviewedMergeRequests, reader);
    const entire = projectCollaborations(itemised(corpus.reviewed_merge_requests), reader);
    const grouping = (projects: ProjectCollaboration<unknown>[]) =>
      projects.map(({ projectFullPath, mergeRequests }) => [
        projectFullPath,
        mergeRequests.map(({ collaborators }) => collaborators),
      ]);

    expect(grouping(projected)).toEqual(grouping(entire));
    expect(collaborationTotals(projected)).toEqual(collaborationTotals(entire));
    expect(largestCollaboration(projected)).toBe(largestCollaboration(entire));
    expect(projected).not.toHaveLength(0);
  });
});
