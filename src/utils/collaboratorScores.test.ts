import { describe, expect, it } from 'vitest';
import { type AuthoredCollaboration, topCollaborators } from './collaboratorScores';

const authoredMR = (overrides: Partial<AuthoredCollaboration> = {}): AuthoredCollaboration => ({
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  ...overrides,
});

describe('topCollaborators', () => {
  it('counts a review per merge request of the reader that somebody reviewed', () => {
    const scored = topCollaborators([authoredMR({ reviewerUsernames: ['ada'] }), authoredMR({ reviewerUsernames: ['ada'] })], [], 'reader'); // prettier-ignore

    expect(scored).toEqual([{ username: 'ada', reviews: 2, coauthored: 0, comments: 0, total: 4 }]);
  });

  it('counts a review the other way too, for the author of a merge request the reader reviewed', () => {
    expect(topCollaborators([], [{ authorUsername: 'ada' }], 'reader')).toEqual([
      { username: 'ada', reviews: 1, coauthored: 0, comments: 0, total: 2 },
    ]);
  });

  it("counts the commits and the comments somebody left on the reader's merge requests", () => {
    const scored = topCollaborators(
      [
        authoredMR({
          commitCounts: [{ author: 'ada', numberOfCommits: 3 }],
          commentCounts: [{ author: 'ada', numberOfComments: 4 }],
        }),
      ],
      [],
      'reader',
    );

    expect(scored).toEqual([{ username: 'ada', reviews: 0, coauthored: 3, comments: 4, total: 7 }]);
  });

  it('ranks by the score and keeps the leading five', () => {
    const commits = (author: string, numberOfCommits: number) => authoredMR({ commitCounts: [{ author, numberOfCommits }] }); // prettier-ignore
    const scored = topCollaborators(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((name, index) => commits(name, index + 1)),
      [],
      'reader',
    );

    expect(scored.map((collaborator) => collaborator.username)).toEqual(['f', 'e', 'd', 'c', 'b']);
  });

  it('leaves out the reader and everybody the person test rules out, on all three axes', () => {
    const nobody = ['reader', 'gitlab-bot', 'project_9_bot', 'unknown'];
    const scored = topCollaborators(
      [
        authoredMR({
          reviewerUsernames: [...nobody, 'ada'],
          commitCounts: nobody.map((author) => ({ author, numberOfCommits: 1 })),
          commentCounts: nobody.map((author) => ({ author, numberOfComments: 1 })),
        }),
      ],
      [{ authorUsername: 'ghost1' }],
      'reader',
    );

    expect(scored).toEqual([{ username: 'ada', reviews: 1, coauthored: 0, comments: 0, total: 2 }]);
  });

  it('has nobody to rank where the reader worked alone', () => {
    expect(topCollaborators([], [], 'reader')).toEqual([]);
  });
});
