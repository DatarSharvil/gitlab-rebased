import { describe, expect, it } from 'vitest';
import { type CommittedMergeRequest, commitCollaborators } from './mrCollaborators';

const committedMR = (overrides: Partial<CommittedMergeRequest> = {}): CommittedMergeRequest => ({
  authorUsername: 'reader',
  commitCounts: [],
  ...overrides,
});

describe('commitCollaborators', () => {
  it("ranks whoever committed to the reader's own merge requests by the commits they made", () => {
    const ranked = commitCollaborators(
      [
        committedMR({
          commitCounts: [
            { author: 'ada', numberOfCommits: 1 },
            { author: 'grace', numberOfCommits: 5 },
          ],
        }),
        committedMR({ commitCounts: [{ author: 'ada', numberOfCommits: 2 }] }),
      ],
      'reader',
      'authored',
    );

    expect(ranked.map(({ username, commitCount }) => [username, commitCount])).toEqual([
      ['grace', 5],
      ['ada', 3],
    ]);
  });

  it('lists each merge request a collaborator committed to, once', () => {
    const mr = committedMR({
      commitCounts: [
        { author: 'ada', numberOfCommits: 1 },
        { author: 'ada', numberOfCommits: 2 },
      ],
    });

    expect(commitCollaborators([mr], 'reader', 'authored')).toEqual([
      { username: 'ada', commitCount: 3, mergeRequests: [mr] },
    ]);
  });

  it("leaves out the reader, the merge request's own author, and everybody the person test rules out", () => {
    const ranked = commitCollaborators(
      [
        committedMR({
          authorUsername: 'linus',
          commitCounts: ['reader', 'linus', 'gitlab-bot', 'unknown', 'ada'].map((author) => ({
            author,
            numberOfCommits: 1,
          })),
        }),
      ],
      'reader',
      'assigned',
    );

    expect(ranked.map(({ username }) => username)).toEqual(['ada']);
  });

  it('credits the author on the family the reader reviewed, because that is whose work it was', () => {
    const ranked = commitCollaborators(
      [
        committedMR({
          authorUsername: 'ada',
          commitCounts: [
            { author: 'ada', numberOfCommits: 4 },
            { author: 'grace', numberOfCommits: 9 },
          ],
        }),
      ],
      'reader',
      'reviewed',
    );

    expect(ranked.map(({ username, commitCount }) => [username, commitCount])).toEqual([['ada', 4]]);
  });

  it('credits nobody for a merge request the reader both wrote and reviewed', () => {
    const mr = committedMR({ authorUsername: 'reader', commitCounts: [{ author: 'reader', numberOfCommits: 3 }] });

    expect(commitCollaborators([mr], 'reader', 'reviewed')).toEqual([]);
  });

  // The person test says who is counted, not which merge requests are read: the placeholder is
  // never credited, and the people who committed alongside it still are.
  it('credits the committers on a merge request nobody authored, and never the placeholder', () => {
    const mr = committedMR({ authorUsername: 'unknown', commitCounts: [{ author: 'ada', numberOfCommits: 1 }] });

    expect(commitCollaborators([mr], 'reader', 'authored').map(({ username }) => username)).toEqual(['ada']);
    expect(commitCollaborators([mr], 'reader', 'reviewed')).toEqual([]);
  });

  it('has nobody to rank where the reader worked alone', () => {
    expect(commitCollaborators([], 'reader', 'authored')).toEqual([]);
  });
});
