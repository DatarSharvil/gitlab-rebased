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
      { username: 'ada', commitCount: 3, mergeRequests: [mr], merged: 0, lastMerged: undefined },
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

  it('credits the committers on a merge request nobody authored, and never the placeholder', () => {
    const mr = committedMR({ authorUsername: 'unknown', commitCounts: [{ author: 'ada', numberOfCommits: 1 }] });

    expect(commitCollaborators([mr], 'reader', 'authored').map(({ username }) => username)).toEqual(['ada']);
    expect(commitCollaborators([mr], 'reader', 'reviewed')).toEqual([]);
  });

  it('lists their merge requests newest merged first, the unmerged last, and counts and dates the merged', () => {
    const mr = (mergedAt: string | null) =>
      committedMR({ mergedAt, commitCounts: [{ author: 'ada', numberOfCommits: 1 }] });
    const [ada] = commitCollaborators(
      [mr('2026-03-01T10:00:00Z'), mr(null), mr('2026-11-30T23:59:59Z'), mr('2026-07-15T08:00:00Z')],
      'reader',
      'authored',
    );

    expect(ada.mergeRequests.map(({ mergedAt }) => mergedAt)).toEqual([
      '2026-11-30T23:59:59Z',
      '2026-07-15T08:00:00Z',
      '2026-03-01T10:00:00Z',
      null,
    ]);
    expect(ada.merged).toBe(3);
    expect(ada.lastMerged).toBe('Nov 2026');
  });

  it('dates the last merge by its month in UTC, whatever the reading clock says', () => {
    const [ada] = commitCollaborators(
      [committedMR({ mergedAt: '2026-12-31T23:30:00-02:00', commitCounts: [{ author: 'ada', numberOfCommits: 1 }] })],
      'reader',
      'authored',
    );

    expect(ada.lastMerged).toBe('Jan 2027');
  });
});
