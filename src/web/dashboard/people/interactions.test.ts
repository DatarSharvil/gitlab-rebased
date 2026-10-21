import { describe, expect, it } from 'vitest';
import { type InteractionDimension, type InteractionSources, interactionPaths, interactions } from './interactions';

const commented = (author: string, numberOfComments = 1) => ({ author, numberOfComments });

const interactionSources = (overrides: Partial<InteractionSources> = {}): InteractionSources => ({
  publicAuthoredMergeRequests: [],
  publicReviewedMergeRequests: [],
  publicIssueRecords: [],
  publicEpicRecords: [],
  ...overrides,
});

const everywhere = { dimension: 'all', path: 'all' } as const;

describe('interactionPaths', () => {
  it('offers every path the chosen family is counted under, beside the option for all of them', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [{ projectFullPath: 'acme/web', commentCounts: [], reviewerUsernames: [] }],
      publicIssueRecords: [{ projectFullPath: 'acme/docs', commentCounts: [] }],
      publicEpicRecords: [{ groupFullPath: 'acme', commentCounts: [] }],
    });

    expect(interactionPaths(sources, 'all')).toEqual(['acme', 'acme/docs', 'acme/web', 'all']);
    expect(interactionPaths(sources, 'authored_merge_requests')).toEqual(['acme/web', 'all']);
    expect(interactionPaths(sources, 'reviewed_merge_requests')).toEqual(['all']);
    expect(interactionPaths(sources, 'issues')).toEqual(['acme/docs', 'all']);
    expect(interactionPaths(sources, 'epics')).toEqual(['acme', 'all']);
  });
});

describe('interactions', () => {
  it('tallies comments across the merge requests, issues and epics of the reader', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [commented('ada', 2)], reviewerUsernames: [] },
      ],
      publicReviewedMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [commented('ada')], authorUsername: 'grace' },
      ],
      publicIssueRecords: [{ projectFullPath: 'acme/docs', commentCounts: [commented('grace', 4)] }],
      publicEpicRecords: [{ groupFullPath: 'acme', commentCounts: [commented('ada')] }],
    });

    expect(interactions(sources, 'comments', everywhere, 'reader')).toEqual([
      { username: 'ada', count: 4 },
      { username: 'grace', count: 4 },
    ]);
  });

  it('counts comments on the chosen family alone', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [commented('ada')], reviewerUsernames: [] },
      ],
      publicIssueRecords: [{ projectFullPath: 'acme/docs', commentCounts: [commented('grace')] }],
    });

    expect(interactions(sources, 'comments', { dimension: 'issues', path: 'all' }, 'reader')).toEqual([
      { username: 'grace', count: 1 },
    ]);
    expect(interactions(sources, 'comments', { dimension: 'authored_merge_requests', path: 'all' }, 'reader')).toEqual([
      { username: 'ada', count: 1 },
    ]);
  });

  it('counts a merge request the reader authored and reviewed once under each dimension, and once under all', () => {
    const comments = [commented('ada', 2)];
    const sources = interactionSources({
      publicAuthoredMergeRequests: [{ projectFullPath: 'acme/web', commentCounts: comments, reviewerUsernames: [] }],
      publicReviewedMergeRequests: [{ projectFullPath: 'acme/web', commentCounts: comments, authorUsername: 'reader' }],
    });

    for (const dimension of ['authored_merge_requests', 'reviewed_merge_requests', 'all'] as const) {
      expect(interactions(sources, 'comments', { dimension, path: 'all' }, 'reader')).toEqual([
        { username: 'ada', count: 2 },
      ]);
    }
  });

  it('counts the author commenting on a merge request the reader reviewed under that dimension alone', () => {
    const sources = interactionSources({
      publicReviewedMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [commented('alice')], authorUsername: 'alice' },
      ],
    });
    const commenters = (dimension: InteractionDimension) =>
      interactions(sources, 'comments', { dimension, path: 'all' }, 'reader');

    expect(commenters('reviewed_merge_requests')).toEqual([{ username: 'alice', count: 1 }]);
    expect(commenters('authored_merge_requests')).toEqual([]);
  });

  it('counts comments under the chosen path alone', () => {
    const sources = interactionSources({
      publicIssueRecords: [
        { projectFullPath: 'acme/docs', commentCounts: [commented('grace')] },
        { projectFullPath: 'acme/web', commentCounts: [commented('ada')] },
      ],
    });

    expect(interactions(sources, 'comments', { dimension: 'all', path: 'acme/web' }, 'reader')).toEqual([
      { username: 'ada', count: 1 },
    ]);
  });

  it('counts a review received per merge request of the reader that somebody reviewed', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [], reviewerUsernames: ['ada', 'grace'] },
        { projectFullPath: 'acme/web', commentCounts: [], reviewerUsernames: ['ada'] },
      ],
    });

    expect(interactions(sources, 'reviews_received', everywhere, 'reader')).toEqual([
      { username: 'ada', count: 2 },
      { username: 'grace', count: 1 },
    ]);
  });

  it('counts the reviews under the chosen path alone, either way round', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [], reviewerUsernames: ['ada'] },
        { projectFullPath: 'acme/docs', commentCounts: [], reviewerUsernames: ['grace'] },
      ],
      publicReviewedMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [], authorUsername: 'ada' },
        { projectFullPath: 'acme/docs', commentCounts: [], authorUsername: 'grace' },
      ],
    });
    const inWeb = { dimension: 'all', path: 'acme/web' } as const;

    expect(interactions(sources, 'reviews_received', inWeb, 'reader')).toEqual([{ username: 'ada', count: 1 }]);
    expect(interactions(sources, 'reviews_given', inWeb, 'reader')).toEqual([{ username: 'ada', count: 1 }]);
  });

  it('counts a review given per merge request the reader reviewed, to its author', () => {
    const sources = interactionSources({
      publicReviewedMergeRequests: [
        { projectFullPath: 'acme/web', commentCounts: [], authorUsername: 'ada' },
        { projectFullPath: 'acme/web', commentCounts: [], authorUsername: 'ada' },
      ],
    });

    expect(interactions(sources, 'reviews_given', everywhere, 'reader')).toEqual([{ username: 'ada', count: 2 }]);
  });

  it.each(['comments'] as const)(
    'leaves the reader and everybody the person test rules out off the %s tally',
    (activity) => {
      const nobody = ['reader', 'gitlab-bot', 'project_4_bot', 'ghost1', 'unknown'];
      const sources = interactionSources({
        publicAuthoredMergeRequests: [
          {
            projectFullPath: 'acme/web',
            commentCounts: nobody.map((author) => commented(author)),
            reviewerUsernames: nobody,
          },
        ],
        publicReviewedMergeRequests: nobody.map((authorUsername) => ({
          projectFullPath: 'acme/web',
          commentCounts: [],
          authorUsername,
        })),
      });

      expect(interactions(sources, activity, everywhere, 'reader')).toEqual([]);
    },
  );
});
