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
import { itemised, population } from './population';
import { mrCollaboratorSources, reviewCollaborationSources, socialNetworkSources } from './socialSources';

const reader = corpus.user_info.username;

const whole: InteractionSources = {
  publicAuthoredMergeRequests: itemised(corpus.authored_merge_requests),
  publicReviewedMergeRequests: itemised(corpus.reviewed_merge_requests),
  publicIssueRecords: itemised(corpus.issues),
  publicEpicRecords: itemised(corpus.epics),
};

describe('socialNetworkSources', () => {
  it('keeps every public record of each family, and reaches no private one', () => {
    const sources = socialNetworkSources(corpus);

    expect(sources.publicAuthoredMergeRequests).toHaveLength(itemised(corpus.authored_merge_requests).length);
    expect(sources.publicReviewedMergeRequests).toHaveLength(itemised(corpus.reviewed_merge_requests).length);
    expect(sources.publicIssueRecords).toHaveLength(itemised(corpus.issues).length);
    expect(sources.publicEpicRecords).toHaveLength(itemised(corpus.epics).length);

    expect(sources.publicAuthoredMergeRequests.length).toBeLessThan(population(corpus.authored_merge_requests).length);
    expect(sources.publicIssueRecords.length).toBeLessThan(population(corpus.issues).length);
  });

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

describe('mrCollaboratorSources', () => {
  it('keeps every public record of each family, and reaches no private one', () => {
    const sources = mrCollaboratorSources(corpus);

    expect(sources.publicAssignedMergeRequests).toHaveLength(itemised(corpus.assigned_merge_requests).length);
    expect(sources.publicAuthoredMergeRequests).toHaveLength(itemised(corpus.authored_merge_requests).length);
    expect(sources.publicReviewedMergeRequests).toHaveLength(itemised(corpus.reviewed_merge_requests).length);

    expect(sources.publicAuthoredMergeRequests.length).toBeLessThan(population(corpus.authored_merge_requests).length);
  });

  it('leaves the ranking, and the count the sentence above it quotes, unchanged on all three families', () => {
    const sources = mrCollaboratorSources(corpus);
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
