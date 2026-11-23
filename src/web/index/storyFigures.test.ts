import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { type StorySources, storyFigures } from './storyFigures';
import { type StoryCapabilities, storyYear } from './storyYear';

type Authored = StorySources['authoredMergeRequests'];
type Reviewed = StorySources['reviewedMergeRequests'];

const sources = (overrides: Partial<StorySources> = {}): StorySources => ({
  authoredMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  reviewedMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  issues: { publicIssues: [], privateIssues: [] },
  epics: { publicEpics: [], privateEpics: [] },
  username: 'reader',
  ...overrides,
});

const publicMR = (overrides: Partial<Authored['publicMergeRequests'][number]> = {}) => ({
  projectId: 'p1',
  projectName: 'public/project',
  title: 'Fix typo in contributor onboarding docs',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  createdAt: '2026-02-01T00:00:00Z',
  mergedAt: null,
  ...overrides,
});

const privateMR = (overrides: Partial<Authored['privateMergeRequests'][number]> = {}) => ({
  projectId: 'p9',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  createdAt: '2026-02-01T00:00:00Z',
  mergedAt: null,
  ...overrides,
});

const reviewedMR = (overrides: Partial<Reviewed['publicMergeRequests'][number]> = {}) => ({
  authorUsername: 'author',
  commentCounts: [],
  createdAt: '2026-02-01T00:00:00Z',
  ...overrides,
});

const authored = (
  publicMergeRequests: Authored['publicMergeRequests'],
  privateMergeRequests: Authored['privateMergeRequests'] = [],
) => ({ authoredMergeRequests: { publicMergeRequests, privateMergeRequests } });

const reviewed = (
  publicMergeRequests: Reviewed['publicMergeRequests'],
  privateMergeRequests: Reviewed['privateMergeRequests'] = [],
) => ({ reviewedMergeRequests: { publicMergeRequests, privateMergeRequests } });

const figures = (
  overrides: Partial<StorySources> = {},
  year: string | number = 2026,
  capabilities: StoryCapabilities = EVERY_CAPABILITY,
  asOf = new Date(),
) => storyFigures(storyYear(sources(overrides), year, capabilities, asOf));

describe('the counts of authored and reviewed work', () => {
  it('counts private work, because a count is an aggregate not content', () => {
    const counted = figures({
      ...authored([publicMR()], [privateMR()]),
      ...reviewed([reviewedMR()], [privateMR(), privateMR()]),
    });

    expect(counted.totalAuthoredMRs).toBe(2);
    expect(counted.totalReviewedMRs).toBe(3);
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

  it('is withheld, not zero, from a run without diff statistics', () => {
    const counted = figures(authored([publicMR({ totalLinesAdded: 10 })]), 2026, { diffStats: false });

    expect(counted.totalLinesAdded).toBeNull();
    expect(counted.totalLinesDeleted).toBeNull();
    expect(counted.shrinkingMRs).toBeNull();
  });

  it('counts the merge requests that removed more than they added, private ones too, and no even one', () => {
    const counted = figures(
      authored(
        [
          publicMR({ totalLinesAdded: 3, totalLinesDeleted: 40 }),
          publicMR({ totalLinesAdded: 5, totalLinesDeleted: 5 }),
        ],
        [
          privateMR({ totalLinesAdded: 0, totalLinesDeleted: 1 }),
          privateMR({ totalLinesAdded: 90, totalLinesDeleted: 6 }),
        ],
      ),
    );

    expect(counted.shrinkingMRs).toBe(2);
  });
});

describe('the collaborator count', () => {
  it('counts reviewers, commit authors and the authors of what the reader reviewed', () => {
    const counted = figures({
      ...authored([publicMR({ reviewerUsernames: ['ada'], commitCounts: [{ author: 'grace' }] })]),
      ...reviewed([reviewedMR({ authorUsername: 'linus' })]),
    });

    expect(counted.uniqueCollaborators).toBe(3);
  });

  it('leaves out the reader and everybody the person test rules out', () => {
    const counted = figures({
      ...authored([
        publicMR({ reviewerUsernames: ['reader', 'gitlab-bot', 'project_8_bot', 'unknown', 'GitLabDuo', 'ada'] }),
      ]),
      ...reviewed([reviewedMR({ authorUsername: 'ghost1' })]),
    });

    expect(counted.uniqueCollaborators).toBe(1);
  });
});

describe('the merge requests Duo reviewed', () => {
  const merged = { mergedAt: '2026-04-02T00:00:00Z' };

  it('counts the merged merge requests with Duo among their reviewers', () => {
    const counted = figures(
      authored([
        publicMR({ ...merged, reviewerUsernames: ['GitLabDuo'] }),
        publicMR({ ...merged, reviewerUsernames: ['mkhalil', 'GitLabDuo'] }),
        publicMR({ ...merged, reviewerUsernames: ['mkhalil'] }),
      ]),
    );

    expect(counted.duoReviewedMRs).toBe(2);
  });

  it('knows Duo by any case of its name, as GitLab matches names', () => {
    const counted = figures(
      authored([
        publicMR({ ...merged, reviewerUsernames: ['gitlabduo'] }),
        publicMR({ ...merged, reviewerUsernames: ['GITLABDUO'] }),
        publicMR({ ...merged, reviewerUsernames: ['GitLabDuo2'] }),
      ]),
    );

    expect(counted.duoReviewedMRs).toBe(2);
  });

  it('cannot count private work, whose reviewers are redacted', () => {
    const redacted = { ...privateMR(merged), reviewerUsernames: ['GitLabDuo'] };

    expect(figures(authored([], [redacted])).duoReviewedMRs).toBe(0);
  });

  it('counts only what merged within the year', () => {
    const counted = figures(
      authored([
        publicMR({ reviewerUsernames: ['GitLabDuo'] }),
        publicMR({ mergedAt: '2025-12-31T23:00:00Z', reviewerUsernames: ['GitLabDuo'] }),
      ]),
    );

    expect(counted.duoReviewedMRs).toBe(0);
  });

  it('is zero for a reader Duo never reviewed for', () => {
    expect(figures(authored([publicMR({ ...merged, reviewerUsernames: ['mkhalil'] })])).duoReviewedMRs).toBe(0);
  });
});

describe('the merged count', () => {
  it('counts only merges within the year, as every other merge figure does', () => {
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
    expect(counted.medianMergeHours).toBe(232);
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

  it('carries the first merge request’s title only when that merge request is public', () => {
    const first = publicMR({ title: 'Fix typo in contributor onboarding docs', mergedAt: '2026-01-16T09:00:00Z' });
    const later = publicMR({ title: 'Later', mergedAt: '2026-03-01T00:00:00Z' });
    expect(figures(authored([later, first])).firstMergedTitle).toBe('Fix typo in contributor onboarding docs');
    expect(figures(authored([later], [privateMR({ mergedAt: '2026-01-05T00:00:00Z' })])).firstMergedTitle).toBeNull();
    expect(figures().firstMergedTitle).toBeNull();
  });
});

describe('the contribution calendar', () => {
  const contributions = (createdAts: string[]) => ({
    contributions: {
      publicContributions: [],
      privateContributions: createdAts.map((createdAt) => ({ createdAt, action: 'pushed' as const })),
    },
  });

  it('counts the year’s contributions, the days they fell on, and each day of the year', () => {
    const counted = figures(
      contributions(['2026-01-01T09:00:00Z', '2026-01-01T10:00:00Z', '2026-03-02T09:00:00Z', '2025-12-31T09:00:00Z']),
      2026,
      EVERY_CAPABILITY,
      new Date('2027-01-01T00:00:00Z'),
    );
    expect(counted.contributions).toBe(3);
    expect(counted.activeDays).toBe(2);
    expect(counted.dailyContributions).toHaveLength(365);
    expect(counted.dailyContributions[0]).toBe(2);
    expect(counted.dailyContributions[60]).toBe(1);
  });

  it('weighs the parts of the day the year’s work fell in', () => {
    const counted = figures(contributions(['2026-02-01T08:00:00Z', '2026-02-02T09:00:00Z', '2026-02-03T20:00:00Z']));
    expect(Object.fromEntries(counted.dayParts.map(({ part, contributions: weight }) => [part, weight]))).toEqual({
      night: 0,
      morning: 2,
      afternoon: 0,
      evening: 1,
    });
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

describe('the usual time to merge', () => {
  const opened = (createdAt: string, mergedAt: string | null = null) => publicMR({ createdAt, mergedAt });

  it('reads the one merge as the usual', () => {
    expect(figures(authored([opened('2026-02-01T00:00:00Z', '2026-02-01T06:00:00Z')])).medianMergeHours).toBe(6);
  });

  it('takes the merges of the year, private work included', () => {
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
  });

  it('keeps a zero-second merge, because no time at all is still a merge', () => {
    const counted = figures(
      authored(
        [
          opened('2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
          opened('2026-02-01T00:00:00Z', '2026-02-03T00:00:00Z'),
        ],
        [privateMR({ createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-02-01T04:00:00Z' })],
      ),
    );

    expect(counted.medianMergeHours).toBe(4);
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

describe('the top collaborators', () => {
  it('ranks people by exchanges: their comments, their reviews of your work and your reviews of theirs', () => {
    const counted = figures({
      ...authored([publicMR({ reviewerUsernames: ['ada'], commentCounts: [{ author: 'ada', numberOfComments: 3 }] })]),
      ...reviewed([reviewedMR({ authorUsername: 'grace', commentCounts: [{ author: 'grace', numberOfComments: 2 }] })]),
      issues: {
        publicIssues: [
          {
            createdAt: '2026-02-01T00:00:00Z',
            closedAt: null,
            commentCounts: [{ author: 'linus', numberOfComments: 5 }],
          },
        ],
        privateIssues: [],
      },
    });

    expect(counted.topCollaborators).toEqual([
      { username: 'linus', exchanges: 5 },
      { username: 'ada', exchanges: 4 },
      { username: 'grace', exchanges: 3 },
    ]);
  });

  it('keeps every collaborator, the leading first, and leaves out the reader and bots', () => {
    const people = Array.from({ length: 30 }, (_, index) => `person${index}`);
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

    expect(counted.topCollaborators.map(({ username }) => username)).toEqual([...people].reverse());
    expect(counted.topCollaborators[0]).toEqual({ username: 'person29', exchanges: 30 });
    expect(counted.topCollaborators[29]).toEqual({ username: 'person0', exchanges: 1 });
  });

  it('names nobody from private work', () => {
    expect(figures(authored([], [privateMR(), privateMR()])).topCollaborators).toEqual([]);
  });
});

describe('a year with nothing merged', () => {
  it('withholds every merge figure, rather than a zero, a day or a month that never happened', () => {
    expect(figures(authored([publicMR()]))).toMatchObject({
      totalMergedMRs: 0,
      firstMergedOn: null,
      projectMerges: [],
      medianMergeHours: null,
      monthlyMerges: Array.from({ length: 12 }, () => 0),
    });
  });
});

describe('the issues and comments of the year', () => {
  const issue = (createdAt: string) => ({ createdAt, closedAt: null, commentCounts: [] });
  const event = (createdAt: string, action: 'commented' | 'pushed') => ({ createdAt, action });

  it('counts the year’s issues, private ones included, because a count is an aggregate not content', () => {
    const counted = figures({
      issues: {
        publicIssues: [issue('2026-03-01T00:00:00Z'), issue('2025-12-31T09:00:00Z')],
        privateIssues: [issue('2026-04-01T00:00:00Z'), issue('2026-05-01T00:00:00Z')],
      },
    });
    expect(counted.issueCount).toBe(3);
  });

  it('counts the reader’s own comments of the year off the contribution calendar, private ones included', () => {
    const counted = figures({
      contributions: {
        publicContributions: [
          event('2026-02-01T08:00:00Z', 'commented'),
          event('2026-02-01T09:00:00Z', 'pushed'),
          event('2025-12-31T09:00:00Z', 'commented'),
        ],
        privateContributions: [event('2026-06-01T08:00:00Z', 'commented')],
      },
    });
    expect(counted.commentCount).toBe(2);
  });

  it('withholds the comment count, not a zero, from a run that published no contribution calendar', () => {
    expect(figures().commentCount).toBeNull();
  });
});
