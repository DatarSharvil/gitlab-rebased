import { describe, expect, it } from 'vitest';
import { type StorySources, storyFigures } from './storyFigures';

const noMergeRequests = { publicMergeRequests: [], privateMergeRequests: [] };
const noIssues = { publicIssues: [], privateIssues: [] };
const noEpics = { publicEpics: [], privateEpics: [] };

const sources = (overrides: Record<string, unknown> = {}): StorySources =>
  ({
    authoredMergeRequests: noMergeRequests,
    reviewedMergeRequests: noMergeRequests,
    issues: noIssues,
    epics: noEpics,
    username: 'reader',
    ...overrides,
  }) as unknown as StorySources;

const publicMR = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'p1',
  projectName: 'public/project',
  projectFullPath: 'public/project',
  title: 'A change',
  webUrl: 'https://gitlab.example.com/public/project/-/merge_requests/1',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  fileTypeCounts: [],
  createdAt: '2026-02-01T00:00:00Z',
  mergedAt: null,
  ...overrides,
});

const privateMR = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'p9',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  createdAt: '2026-02-01T00:00:00Z',
  mergedAt: null,
  ...overrides,
});

const authored = (publicMergeRequests: unknown[], privateMergeRequests: unknown[] = []) => ({
  authoredMergeRequests: { publicMergeRequests, privateMergeRequests },
});

const reviewed = (publicMergeRequests: unknown[], privateMergeRequests: unknown[] = []) => ({
  reviewedMergeRequests: { publicMergeRequests, privateMergeRequests },
});

const figures = (overrides: Record<string, unknown> = {}, year: string | number = 2026) =>
  storyFigures(sources(overrides), year);

describe('the counts of a record family', () => {
  it('counts private work, because a count is an aggregate not content', () => {
    const counted = figures({
      ...authored([publicMR()], [privateMR()]),
      ...reviewed([publicMR()], [privateMR(), privateMR()]),
      issues: { publicIssues: [{ commentCounts: [] }], privateIssues: [{}, {}] },
      epics: { publicEpics: [], privateEpics: [{}] },
    });

    expect(counted.totalAuthoredMRs).toBe(2);
    expect(counted.totalReviewedMRs).toBe(3);
    expect(counted.totalIssues).toBe(3);
    expect(counted.totalEpics).toBe(1);
  });
});

describe('the line counts', () => {
  it('adds up private work, because a line count is an aggregate not content', () => {
    const counted = figures(
      authored(
        [publicMR({ totalLinesAdded: 10, totalLinesDeleted: 4 })],
        [privateMR({ totalLinesAdded: 90, totalLinesDeleted: 6 })],
      ),
    );

    expect(counted.totalLinesAdded).toBe(100);
    expect(counted.totalLinesDeleted).toBe(10);
  });
});

describe('the project count', () => {
  it('counts a project once across authoring and reviewing', () => {
    const counted = figures({
      ...authored([publicMR({ projectId: 'p1' }), publicMR({ projectId: 'p2' })]),
      ...reviewed([publicMR({ projectId: 'p1' })]),
    });

    expect(counted.uniqueProjects).toBe(2);
  });

  it('counts a private project, because the count is an aggregate and the id never leaves', () => {
    expect(figures(authored([publicMR({ projectId: 'p1' })], [privateMR({ projectId: 'p9' })])).uniqueProjects).toBe(2);
  });
});

describe('the collaborator count', () => {
  it('counts reviewers, commit authors and the authors of what the reader reviewed', () => {
    const counted = figures({
      ...authored([publicMR({ reviewerUsernames: ['ada'], commitCounts: [{ author: 'grace', numberOfCommits: 2 }] })]),
      ...reviewed([publicMR({ authorUsername: 'linus' })]),
    });

    expect(counted.uniqueCollaborators).toBe(3);
  });

  it('leaves out the reader and everybody the person test rules out', () => {
    const counted = figures({
      ...authored([
        publicMR({ reviewerUsernames: ['reader', 'gitlab-bot', 'project_8_bot', 'unknown', 'GitLabDuo', 'ada'] }),
      ]),
      ...reviewed([publicMR({ authorUsername: 'ghost1' })]),
    });

    expect(counted.uniqueCollaborators).toBe(1);
  });
});

describe('the top languages', () => {
  it('ranks extensions by the files touched and keeps the leading six', () => {
    const extensions = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const counted = figures(
      authored([
        publicMR({ fileTypeCounts: extensions.map((extension, index) => ({ extension, count: index + 1 })) }),
        publicMR({ fileTypeCounts: [{ extension: 'a', count: 100 }] }),
      ]),
    );

    expect(counted.topLanguages).toEqual([
      ['a', 101],
      ['g', 7],
      ['f', 6],
      ['e', 5],
      ['d', 4],
      ['c', 3],
    ]);
  });
});

describe('the busiest month', () => {
  it('names the month the most merge requests merged in, private work included', () => {
    const counted = figures(
      authored(
        [publicMR({ mergedAt: '2026-03-04T10:00:00Z' }), publicMR({ mergedAt: '2026-07-01T10:00:00Z' })],
        [privateMR({ mergedAt: '2026-07-09T10:00:00Z' })],
      ),
    );

    expect(counted.busiestMonth).toEqual({ month: 'July 2026', count: 2 });
  });
});

describe('the most active project', () => {
  it('names the project the most merge requests were authored in', () => {
    const counted = figures(
      authored([publicMR({ projectName: 'one' }), publicMR({ projectName: 'two' }), publicMR({ projectName: 'two' })]),
    );

    expect(counted.mostActiveProject).toEqual(['two', 2]);
  });

  it('names no project when a private one leads, because a project name is content', () => {
    expect(figures(authored([], [privateMR(), privateMR()])).mostActiveProject).toEqual(['N/A', 0]);
  });
});

describe('the review comment count', () => {
  it('counts the comments the reader left, not those of everyone else', () => {
    const counted = figures(
      reviewed([
        publicMR({
          commentCounts: [
            { author: 'reader', numberOfComments: 3 },
            { author: 'ada', numberOfComments: 9 },
          ],
        }),
        publicMR({ commentCounts: [{ author: 'reader', numberOfComments: 4 }] }),
      ]),
    );

    expect(counted.totalComments).toBe(7);
  });
});

describe('the active days', () => {
  it('counts the days of the reported year', () => {
    const counted = figures(
      authored([
        publicMR({ createdAt: '2026-01-01T09:00:00Z', mergedAt: '2026-01-02T09:00:00Z' }),
        publicMR({ createdAt: '2025-12-30T09:00:00Z', mergedAt: null }),
      ]),
    );

    expect(counted.activeDays).toBe(2);
  });
});

describe('the cycle time', () => {
  it('averages the hours from opening to merging over the merged population', () => {
    const counted = figures(
      authored(
        [publicMR({ createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-01T10:00:00Z' })],
        [privateMR({ createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-01T20:00:00Z' })],
      ),
    );

    expect(counted.averageMRCycleTime).toBe(15);
    expect(counted.totalMergedMRs).toBe(2);
  });

  it('keeps a merge from the year before, being every merge the run read, as the share card shows', () => {
    const counted = figures(
      authored([publicMR({ createdAt: '2025-03-01T00:00:00Z', mergedAt: '2025-03-01T08:00:00Z' })]),
    );

    expect(counted.averageMRCycleTime).toBe(8);
    expect(counted.totalMergedMRs).toBe(0);
  });
});

describe('the merged count', () => {
  it('counts only merges dated within the year, as the months, the projects and the first merge do', () => {
    const counted = figures(
      authored(
        [
          publicMR({ createdAt: '2025-11-02T00:00:00Z', mergedAt: '2025-12-31T23:00:00Z' }),
          publicMR({ createdAt: '2025-12-20T00:00:00Z', mergedAt: '2026-01-05T08:00:00Z' }),
          publicMR({ createdAt: '2026-12-30T00:00:00Z', mergedAt: '2027-01-02T00:00:00Z' }),
          publicMR({ mergedAt: null }),
        ],
        [privateMR({ createdAt: '2026-03-01T00:00:00Z', mergedAt: '2026-03-04T00:00:00Z' })],
      ),
    );
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

    expect(counted.totalMergedMRs).toBe(2);
    expect(sum(counted.monthlyMerges)).toBe(counted.totalMergedMRs);
    expect(sum(counted.projectMerges.map(({ merged }) => merged))).toBe(counted.totalMergedMRs);
    expect(counted.firstMergedOn).toBe('2026-01-05');
  });

  it('is zero, with no months, projects or first merge, when every merge fell in another year', () => {
    const counted = figures(
      authored([publicMR({ createdAt: '2025-05-01T00:00:00Z', mergedAt: '2025-05-02T00:00:00Z' })]),
    );

    expect(counted.totalMergedMRs).toBe(0);
    expect(counted.monthlyMerges.every((count) => count === 0)).toBe(true);
    expect(counted.projectMerges).toEqual([]);
    expect(counted.firstMergedOn).toBeNull();
  });
});

describe('the first merge', () => {
  it('is the day the one merge request merged', () => {
    expect(figures(authored([publicMR({ mergedAt: '2026-04-09T15:30:00Z' })])).firstMergedOn).toBe('2026-04-09');
  });

  it('is the earliest merge of the year, private work and work opened last year included', () => {
    const counted = figures(
      authored(
        [
          publicMR({ createdAt: '2025-01-10T00:00:00Z', mergedAt: '2025-01-11T00:00:00Z' }),
          publicMR({ createdAt: '2026-01-02T00:00:00Z', mergedAt: '2026-03-01T00:00:00Z' }),
        ],
        [privateMR({ createdAt: '2025-12-20T00:00:00Z', mergedAt: '2026-01-05T08:00:00Z' })],
      ),
    );

    expect(counted.firstMergedOn).toBe('2026-01-05');
  });
});

describe('the merges per project', () => {
  const merged = (projectId: string, more: Record<string, unknown> = {}) =>
    publicMR({ projectId, projectName: `group/${projectId}`, mergedAt: '2026-05-01T00:00:00Z', ...more });

  it('is one named project when every merge landed in it, leaving out what did not merge this year', () => {
    const counted = figures(
      authored([
        merged('a'),
        merged('a'),
        merged('a', { mergedAt: null }),
        merged('a', { mergedAt: '2025-12-31T00:00:00Z' }),
      ]),
    );

    expect(counted.projectMerges).toEqual([{ name: 'group/a', merged: 2 }]);
  });

  it('ranks many projects largest first', () => {
    const counted = figures(authored([merged('a'), merged('b'), merged('b'), merged('c'), merged('b'), merged('c')]));

    expect(counted.projectMerges).toEqual([
      { name: 'group/b', merged: 3 },
      { name: 'group/c', merged: 2 },
      { name: 'group/a', merged: 1 },
    ]);
  });

  it('counts a private project without naming it, because a project name is content', () => {
    const counted = figures(
      authored(
        [merged('a')],
        [
          privateMR({ projectId: 'p9', mergedAt: '2026-02-01T00:00:00Z' }),
          privateMR({ projectId: 'p9', mergedAt: '2026-03-01T00:00:00Z' }),
        ],
      ),
    );

    expect(counted.projectMerges).toEqual([
      { name: null, merged: 2 },
      { name: 'group/a', merged: 1 },
    ]);
  });

  it('breaks a tie the same way every time, named projects first and then by name', () => {
    const counted = figures(
      authored([merged('b'), merged('a')], [privateMR({ projectId: 'p9', mergedAt: '2026-02-01T00:00:00Z' })]),
    );

    expect(counted.projectMerges).toEqual([
      { name: 'group/a', merged: 1 },
      { name: 'group/b', merged: 1 },
      { name: null, merged: 1 },
    ]);
  });
});

describe('the personal bests and their usual', () => {
  const opened = (createdAt: string, mergedAt: string | null = null) => publicMR({ createdAt, mergedAt });

  it('reads the one merge as both the best and the usual', () => {
    const counted = figures(authored([opened('2026-02-01T00:00:00Z', '2026-02-01T06:00:00Z')]));

    expect(counted.fastestMergeHours).toBe(6);
    expect(counted.medianMergeHours).toBe(6);
    expect(counted.medianOpenDays).toBe(0.25);
  });

  it('takes the usual time open from the same merges as the usual time to merge', () => {
    const counted = figures(
      authored(
        [
          opened('2025-06-01T00:00:00Z', '2025-06-03T00:00:00Z'),
          opened('2026-02-01T00:00:00Z', '2026-02-01T12:00:00Z'),
          opened('2026-02-01T00:00:00Z'),
        ],
        [privateMR({ createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-01T06:00:00Z' })],
      ),
    );

    expect(counted.medianMergeHours).toBe(9);
    expect(counted.medianOpenDays).toBe((counted.medianMergeHours ?? 0) / 24);
  });

  it('keeps a zero-second merge as the fastest, because no time at all is still a merge', () => {
    const counted = figures(
      authored(
        [
          opened('2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
          opened('2026-02-01T00:00:00Z', '2026-02-03T00:00:00Z'),
        ],
        [privateMR({ createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-01T04:00:00Z' })],
      ),
    );

    expect(counted.fastestMergeHours).toBe(0);
    expect(counted.medianMergeHours).toBe(4);
    expect(counted.medianOpenDays).toBeCloseTo(4 / 24);
  });

  it('counts only the merges within the year, as the merged count does', () => {
    const counted = figures(
      authored([
        opened('2025-03-01T00:00:00Z', '2025-03-01T01:00:00Z'),
        opened('2025-01-01T00:00:00Z', '2025-12-01T00:00:00Z'),
        opened('2025-12-30T00:00:00Z', '2026-01-02T00:00:00Z'),
      ]),
    );

    expect(counted.totalMergedMRs).toBe(1);
    expect(counted.fastestMergeHours).toBe(72);
    expect(counted.medianMergeHours).toBe(72);
    expect(counted.medianOpenDays).toBe(3);
    expect(counted.longestOpen).toEqual({ days: 3 });
  });

  it('withholds the merge figures when nothing merged within the year, though something merged before it', () => {
    const counted = figures(authored([opened('2025-03-01T00:00:00Z', '2025-03-02T00:00:00Z')]));

    expect(counted.fastestMergeHours).toBeNull();
    expect(counted.medianMergeHours).toBeNull();
    expect(counted.medianOpenDays).toBeNull();
    expect(counted.longestOpen).toBeNull();
  });

  it('takes the usual streak as the middle run of active days', () => {
    const days = ['03-01', '03-02', '03-03', '03-10', '03-20', '03-21'];
    const counted = figures(authored(days.map((day) => opened(`2026-${day}T09:00:00Z`))));

    expect(counted.medianStreakDays).toBe(2);
  });

  it('withholds the usual streak when no day of the year was active', () => {
    expect(figures(authored([opened('2025-03-01T09:00:00Z')])).medianStreakDays).toBeNull();
  });
});

describe('the merges per month', () => {
  it('counts the merges of each month of the year, private work included', () => {
    const counted = figures(
      authored(
        [publicMR({ mergedAt: '2026-03-04T10:00:00Z' }), publicMR({ mergedAt: '2025-03-04T10:00:00Z' })],
        [privateMR({ mergedAt: '2026-07-09T10:00:00Z' }), privateMR({ mergedAt: '2026-07-19T10:00:00Z' })],
      ),
    );

    expect(counted.monthlyMerges).toEqual([0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 0]);
  });
});

describe('the reviews per month', () => {
  it('counts the merge requests reviewed in each month of the year, private work included', () => {
    const counted = figures(
      reviewed(
        [publicMR({ createdAt: '2026-01-04T10:00:00Z' }), publicMR({ createdAt: '2025-05-04T10:00:00Z' })],
        [privateMR({ createdAt: '2026-05-09T10:00:00Z' }), privateMR({ createdAt: '2026-05-19T10:00:00Z' })],
      ),
    );

    expect(counted.monthlyReviews).toEqual([1, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('is a month of no reviews each, when nothing was reviewed', () => {
    expect(figures().monthlyReviews).toEqual(Array.from({ length: 12 }, () => 0));
  });
});

describe('the merges per week', () => {
  const mergedOn = (count: number, mergedAt: string) => Array.from({ length: count }, () => privateMR({ mergedAt }));

  it('spreads the merges of a past year over its weeks', () => {
    const counted = storyFigures(sources(authored([], mergedOn(73, '2025-06-01T00:00:00Z'))), 2025);

    expect(counted.mergesPerWeek).toBeCloseTo(1.4);
  });

  it('spreads the merges of the year in progress over the weeks so far', () => {
    const counted = storyFigures(
      sources(authored([], mergedOn(6, '2026-01-05T00:00:00Z'))),
      2026,
      new Date('2026-01-14T12:00:00Z'),
    );

    expect(counted.mergesPerWeek).toBe(3);
  });
});

describe('the longest streak', () => {
  it('is the longest run of active days, with its first and last day', () => {
    const days = ['03-01', '03-02', '03-03', '03-10'];
    const counted = figures(authored(days.map((day) => publicMR({ createdAt: `2026-${day}T09:00:00Z` }))));

    expect(counted.longestStreak).toEqual({ days: 3, from: '2026-03-01', to: '2026-03-03' });
  });

  it('is withheld when no day of the year was active', () => {
    expect(figures().longestStreak).toBeNull();
  });
});

describe('the longest-open merge request', () => {
  it('counts the days of the merge request that stayed open longest before merging', () => {
    const counted = figures(
      authored([
        publicMR({ title: 'Quick fix', createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-02T00:00:00Z' }),
        publicMR({ title: 'Long haul', createdAt: '2026-01-01T00:00:00Z', mergedAt: '2026-01-31T12:00:00Z' }),
        publicMR({ title: 'Never merged', createdAt: '2025-01-01T00:00:00Z', mergedAt: null }),
      ]),
    );

    expect(counted.longestOpen).toEqual({ days: 30.5 });
  });

  it('counts the days of a private one, because a length is an aggregate', () => {
    const counted = figures(
      authored(
        [publicMR({ createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-02T00:00:00Z' })],
        [privateMR({ createdAt: '2026-01-01T00:00:00Z', mergedAt: '2026-01-11T00:00:00Z' })],
      ),
    );

    expect(counted.longestOpen).toEqual({ days: 10 });
  });
});

describe('the top collaborators', () => {
  it('ranks people by exchanges: their comments, their reviews of your work and your reviews of theirs', () => {
    const counted = figures({
      ...authored([publicMR({ reviewerUsernames: ['ada'], commentCounts: [{ author: 'ada', numberOfComments: 3 }] })]),
      ...reviewed([publicMR({ authorUsername: 'grace', commentCounts: [{ author: 'grace', numberOfComments: 2 }] })]),
      issues: {
        publicIssues: [{ ...publicMR(), commentCounts: [{ author: 'linus', numberOfComments: 5 }] }],
        privateIssues: [],
      },
    });

    expect(counted.topCollaborators).toEqual([
      { username: 'linus', exchanges: 5 },
      { username: 'ada', exchanges: 4 },
      { username: 'grace', exchanges: 3 },
    ]);
  });

  it('keeps the leading nine and leaves out the reader and bots', () => {
    const people = Array.from({ length: 10 }, (_, index) => `person${index}`);
    const counted = figures(
      authored(
        people.map((_, index) =>
          publicMR({
            reviewerUsernames: [
              ...people.slice(index),
              'reader',
              'gitlab-bot',
              'project_8_bot',
              'GitLabDuo',
              'gitlab-dependency-update-bot',
            ],
          }),
        ),
      ),
    );

    expect(counted.topCollaborators.map(({ username }) => username)).toEqual(people.slice(1).reverse());
    expect(counted.topCollaborators[0]).toEqual({ username: 'person9', exchanges: 10 });
    expect(counted.topCollaborators[8]).toEqual({ username: 'person1', exchanges: 2 });
  });

  it('names nobody from private work', () => {
    expect(figures(authored([], [privateMR(), privateMR()])).topCollaborators).toEqual([]);
  });
});

describe('the joined date', () => {
  it('is the day the reader joined', () => {
    expect(figures({ joinedAt: '2019-05-02T08:00:00Z' }).joinedAt).toBe('2019-05-02T08:00:00Z');
  });

  it('is withheld when the run did not read it', () => {
    expect(figures().joinedAt).toBeNull();
  });
});

describe('a year with nothing merged', () => {
  it('withholds every merge figure, rather than a zero, a day or a month that never happened', () => {
    expect(figures(authored([publicMR()]))).toMatchObject({
      totalMergedMRs: 0,
      busiestMonth: { month: 'N/A', count: 0 },
      averageMRCycleTime: null,
      firstMergedOn: null,
      projectMerges: [],
      fastestMergeHours: null,
      medianMergeHours: null,
      medianOpenDays: null,
      monthlyMerges: Array.from({ length: 12 }, () => 0),
      mergesPerWeek: null,
      longestOpen: null,
    });
  });
});
