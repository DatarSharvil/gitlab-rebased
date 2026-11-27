import { describe, expect, it } from 'vitest';
import {
  type InteractionDimension,
  type InteractionSources,
  interactionPaths,
  interactions,
  reciprocity,
  together,
} from './interactions';

const commented = (author: string, numberOfComments = 1) => ({ author, numberOfComments });

type Comments = ReturnType<typeof commented>[];

const url = (title: string) => `https://gitlab.com/${title}`;

const record = (title: string, commentCounts: Comments) => ({
  title,
  webUrl: url(title),
  commentCounts,
});

const authored = (title: string, comments: Comments, reviewers: string[] = [], path = 'acme/web') => ({
  ...record(title, comments),
  projectFullPath: path,
  reviewerUsernames: reviewers,
});

const reviewed = (title: string, comments: Comments, author: string, path = 'acme/web') => ({
  ...record(title, comments),
  projectFullPath: path,
  authorUsername: author,
});

const issue = (title: string, comments: Comments, path = 'acme/docs') => ({
  ...record(title, comments),
  projectFullPath: path,
});

const epic = (title: string, comments: Comments) => ({
  ...record(title, comments),
  groupFullPath: 'acme',
});

const item = (title: string, comments: number, conversation = false) => ({
  title,
  webUrl: url(title),
  comments,
  conversation,
});

const interactionSources = (overrides: Partial<InteractionSources> = {}): InteractionSources => ({
  publicAuthoredMergeRequests: [],
  publicReviewedMergeRequests: [],
  publicIssueRecords: [],
  publicEpicRecords: [],
  ...overrides,
});

const everywhere = { dimension: 'all', path: 'all' } as const;

const tally = (...args: Parameters<typeof interactions>) =>
  interactions(...args).map(({ username, count }) => ({ username, count }));

describe('interactionPaths', () => {
  it('offers every path the chosen family is counted under, beside the option for all of them', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('mr', [])],
      publicIssueRecords: [issue('issue', [])],
      publicEpicRecords: [epic('epic', [])],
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
      publicAuthoredMergeRequests: [authored('mr', [commented('ada', 2)])],
      publicReviewedMergeRequests: [reviewed('review', [commented('ada')], 'grace')],
      publicIssueRecords: [issue('issue', [commented('grace', 4)])],
      publicEpicRecords: [epic('epic', [commented('ada')])],
    });

    expect(tally(sources, 'comments', everywhere, 'reader')).toEqual([
      { username: 'ada', count: 4 },
      { username: 'grace', count: 4 },
    ]);
  });

  it('lists the records a person commented on, theirs most first, marking those the reader commented on too', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('mr', [commented('ada'), commented('reader')])],
      publicIssueRecords: [issue('issue', [commented('ada', 3)])],
      publicEpicRecords: [epic('epic', [commented('ada', 2), commented('reader')])],
    });

    expect(interactions(sources, 'comments', everywhere, 'reader')[0].items).toEqual([
      item('issue', 3),
      item('epic', 2, true),
      item('mr', 1, true),
    ]);
  });

  it.each([
    ['authored_merge_requests', 'mr'],
    ['reviewed_merge_requests', 'review'],
    ['issues', 'issue'],
    ['epics', 'epic'],
  ] as const)('counts and lists comments on %s alone', (dimension, title) => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('mr', [commented('ada')])],
      publicReviewedMergeRequests: [reviewed('review', [commented('ada')], 'grace')],
      publicIssueRecords: [issue('issue', [commented('ada')])],
      publicEpicRecords: [epic('epic', [commented('ada')])],
    });

    expect(interactions(sources, 'comments', { dimension, path: 'all' }, 'reader')).toEqual([
      { username: 'ada', count: 1, items: [item(title, 1)] },
    ]);
  });

  it('counts a merge request the reader authored and reviewed once under each dimension, and once under all', () => {
    const comments = [commented('ada', 2)];
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('mr', comments)],
      publicReviewedMergeRequests: [reviewed('mr', comments, 'reader')],
    });

    for (const dimension of ['authored_merge_requests', 'reviewed_merge_requests', 'all'] as const) {
      expect(interactions(sources, 'comments', { dimension, path: 'all' }, 'reader')).toEqual([
        { username: 'ada', count: 2, items: [item('mr', 2)] },
      ]);
    }
  });

  it('counts the author commenting on a merge request the reader reviewed under that dimension alone', () => {
    const sources = interactionSources({
      publicReviewedMergeRequests: [reviewed('review', [commented('alice')], 'alice')],
    });
    const commenters = (dimension: InteractionDimension) =>
      tally(sources, 'comments', { dimension, path: 'all' }, 'reader');

    expect(commenters('reviewed_merge_requests')).toEqual([{ username: 'alice', count: 1 }]);
    expect(commenters('authored_merge_requests')).toEqual([]);
  });

  it('counts comments under the chosen path alone', () => {
    const sources = interactionSources({
      publicIssueRecords: [issue('docs', [commented('grace')]), issue('web', [commented('ada')], 'acme/web')],
    });

    expect(tally(sources, 'comments', { dimension: 'all', path: 'acme/web' }, 'reader')).toEqual([
      { username: 'ada', count: 1 },
    ]);
  });

  it('counts and lists the merge requests of the reader each reviewer reviewed', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        authored('first', [], ['ada', 'grace']),
        authored('second', [commented('ada', 2), commented('reader')], ['ada']),
      ],
    });

    expect(interactions(sources, 'reviews_received', everywhere, 'reader')).toEqual([
      { username: 'ada', count: 2, items: [item('second', 2, true), item('first', 0)] },
      { username: 'grace', count: 1, items: [item('first', 0)] },
    ]);
  });

  it('counts and lists the merge requests the reader reviewed, to their author', () => {
    const sources = interactionSources({
      publicReviewedMergeRequests: [reviewed('first', [], 'ada'), reviewed('second', [commented('ada')], 'ada')],
    });

    expect(interactions(sources, 'reviews_given', everywhere, 'reader')).toEqual([
      { username: 'ada', count: 2, items: [item('second', 1), item('first', 0)] },
    ]);
  });

  it('counts the reviews under the chosen path alone, either way round', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('web', [], ['ada']), authored('docs', [], ['grace'], 'acme/docs')],
      publicReviewedMergeRequests: [reviewed('web', [], 'ada'), reviewed('docs', [], 'grace', 'acme/docs')],
    });
    const inWeb = { dimension: 'all', path: 'acme/web' } as const;

    expect(tally(sources, 'reviews_received', inWeb, 'reader')).toEqual([{ username: 'ada', count: 1 }]);
    expect(tally(sources, 'reviews_given', inWeb, 'reader')).toEqual([{ username: 'ada', count: 1 }]);
  });

  it.each(['comments'] as const)(
    'leaves the reader and everybody the person test rules out off the %s tally',
    (activity) => {
      const nobody = ['reader', 'gitlab-bot', 'project_4_bot', 'ghost1', 'unknown'];
      const sources = interactionSources({
        publicAuthoredMergeRequests: [
          authored(
            'mr',
            nobody.map((author) => commented(author)),
            nobody,
          ),
        ],
        publicReviewedMergeRequests: nobody.map((author) => reviewed(author, [], author)),
      });

      expect(interactions(sources, activity, everywhere, 'reader')).toEqual([]);
    },
  );
});

describe('together', () => {
  it('counts what the reader and one person did with each other, under the filter', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        authored('mine', [commented('ada', 3), commented('reader')], ['ada']),
        authored('elsewhere', [commented('ada', 5)], ['ada'], 'acme/docs'),
      ],
      publicReviewedMergeRequests: [reviewed('theirs', [commented('ada')], 'ada')],
      publicIssueRecords: [issue('issue', [commented('ada', 2), commented('reader')], 'acme/web')],
    });

    expect(together(sources, { dimension: 'all', path: 'acme/web' }, 'reader', 'ada')).toEqual({
      comments: 6,
      reviewsReceived: 1,
      reviewsGiven: 1,
      conversations: 2,
    });
  });

  it('counts nothing for somebody the reader did nothing with', () => {
    expect(together(interactionSources(), everywhere, 'reader', 'ada')).toEqual({
      comments: 0,
      reviewsReceived: 0,
      reviewsGiven: 0,
      conversations: 0,
    });
  });
});

describe('reciprocity', () => {
  it('sets the reviews the reader gave each collaborator against those they received, most traded first', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [
        authored('one', [], ['ada', 'bob']),
        authored('two', [], ['ada']),
        authored('three', [], ['ada'], 'acme/docs'),
      ],
      publicReviewedMergeRequests: [
        reviewed('theirs', [], 'ada'),
        reviewed('cyd', [], 'cyd'),
        reviewed('cyd2', [], 'cyd'),
      ],
    });

    expect(reciprocity(sources, 'reader')).toEqual([
      { username: 'ada', given: 1, received: 3 },
      { username: 'cyd', given: 2, received: 0 },
      { username: 'bob', given: 0, received: 1 },
    ]);
  });

  it('leaves out the reader and bots, either way round', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('mine', [], ['reader', 'gitlab-bot', 'project_7_bot', 'GitLabDuo'])],
      publicReviewedMergeRequests: [reviewed('own', [], 'reader'), reviewed('bot', [], 'gitlab-dependency-update-bot')],
    });

    expect(reciprocity(sources, 'reader')).toEqual([]);
  });

  it('orders collaborators who traded as many reviews by name', () => {
    const sources = interactionSources({
      publicAuthoredMergeRequests: [authored('one', [], ['zed'])],
      publicReviewedMergeRequests: [reviewed('theirs', [], 'amy')],
    });

    expect(reciprocity(sources, 'reader').map(({ username }) => username)).toEqual(['amy', 'zed']);
  });
});
