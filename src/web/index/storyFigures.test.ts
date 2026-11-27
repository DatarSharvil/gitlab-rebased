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
  projectFullPath: 'public/project',
  title: 'Fix typo in contributor onboarding docs',
  webUrl: 'https://gitlab.example/public/project/-/merge_requests/1',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  createdAt: '2026-02-01T00:00:00Z',
  mergedAt: null,
  pipelineCount: null,
  failedJobCount: null,
  ...overrides,
});

const privateMR = (overrides: Partial<Authored['privateMergeRequests'][number]> = {}) => ({
  projectId: 'p9',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  createdAt: '2026-02-01T00:00:00Z',
  mergedAt: null,
  pipelineCount: null,
  failedJobCount: null,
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

  it('carries the first merge request’s title and address only when that merge request is public', () => {
    const first = publicMR({
      title: 'Fix typo in contributor onboarding docs',
      webUrl: 'https://gitlab.example/public/project/-/merge_requests/7',
      mergedAt: '2026-01-16T09:00:00Z',
    });
    const later = publicMR({ title: 'Later', mergedAt: '2026-03-01T00:00:00Z' });
    const privateFirst = figures(authored([later], [privateMR({ mergedAt: '2026-01-05T00:00:00Z' })]));
    expect(figures(authored([later, first]))).toMatchObject({
      firstMergedTitle: 'Fix typo in contributor onboarding docs',
      firstMergedUrl: 'https://gitlab.example/public/project/-/merge_requests/7',
    });
    expect(privateFirst).toMatchObject({ firstMergedTitle: null, firstMergedUrl: null });
    expect(figures()).toMatchObject({ firstMergedTitle: null, firstMergedUrl: null });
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

  it('counts the year’s work into the hour of the day it fell in', () => {
    const counted = figures(contributions(['2026-02-01T08:00:00Z', '2026-02-02T08:30:00Z', '2026-02-03T20:00:00Z']));
    expect(counted.hourly).toHaveLength(24);
    expect({ 8: counted.hourly[8], 20: counted.hourly[20], 9: counted.hourly[9] }).toEqual({ 8: 2, 20: 1, 9: 0 });
  });
});

describe('the merges per project', () => {
  const merged = (projectId: string, more: Record<string, unknown> = {}) =>
    publicMR({
      projectId,
      projectName: `group/${projectId}`,
      projectFullPath: `parent/group/${projectId}`,
      mergedAt: '2026-05-01T00:00:00Z',
      ...more,
    });

  it('is one named project when every merge landed in it, leaving out what did not merge this year', () => {
    const counted = figures(
      authored([
        merged('a'),
        merged('a'),
        merged('a', { mergedAt: null }),
        merged('a', { mergedAt: '2025-12-31T00:00:00Z' }),
      ]),
    );

    expect(counted.projectMerges).toEqual([{ name: 'group/a', merged: 2, path: 'parent/group/a' }]);
  });

  it('ranks many projects largest first', () => {
    const counted = figures(authored([merged('a'), merged('b'), merged('b'), merged('c'), merged('b'), merged('c')]));

    expect(counted.projectMerges).toEqual([
      { name: 'group/b', merged: 3, path: 'parent/group/b' },
      { name: 'group/c', merged: 2, path: 'parent/group/c' },
      { name: 'group/a', merged: 1, path: 'parent/group/a' },
    ]);
  });

  it('counts a private project without its name or path, because both are content', () => {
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
      { name: null, merged: 2, path: null },
      { name: 'group/a', merged: 1, path: 'parent/group/a' },
    ]);
  });

  it('breaks a tie the same way every time, named projects first and then by name', () => {
    const counted = figures(
      authored([merged('b'), merged('a')], [privateMR({ projectId: 'p9', mergedAt: '2026-02-01T00:00:00Z' })]),
    );

    expect(counted.projectMerges).toEqual([
      { name: 'group/a', merged: 1, path: 'parent/group/a' },
      { name: 'group/b', merged: 1, path: 'parent/group/b' },
      { name: null, merged: 1, path: null },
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
            state: 'opened',
            title: 'Plan the migration',
            webUrl: 'https://gitlab.example/public/project/-/issues/1',
            commentCount: 5,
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

  it('leaves group bots and service accounts out of a year of forty teammates, by the usernames GitLab gives them', () => {
    const people = Array.from({ length: 40 }, (_, index) => `teammate${index}`);
    const machines = ['group_4242_bot_7f3a9c', 'service_account_group_4242_b81d2e', 'service_account_5c0ffee'];
    const counted = figures(authored(people.map((person) => publicMR({ reviewerUsernames: [person, ...machines] }))));

    expect(counted.uniqueCollaborators).toBe(40);
    expect(counted.topCollaborators.map(({ username }) => username)).toEqual(people);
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

const MR_URL = 'https://gitlab.example/public/project/-/merge_requests/1';

describe('the longest road', () => {
  const open = (days: number, more: Partial<Authored['publicMergeRequests'][number]> = {}) =>
    publicMR({
      createdAt: '2026-01-01T00:00:00Z',
      mergedAt: new Date(Date.UTC(2026, 0, 1) + days * 86_400_000).toISOString(),
      ...more,
    });

  it('is the merged change open longest before it merged, in whole days', () => {
    const longest = open(40.2, {
      title: 'Longest',
      webUrl: 'https://gitlab.example/public/project/-/merge_requests/40',
    });
    const counted = figures(authored([open(1), open(35.5, { title: 'Shorter' }), longest]));

    expect(counted.longestRoad).toEqual({ title: 'Longest', url: longest.webUrl, days: 40 });
  });

  it('is left out when no change took thirty days', () => {
    expect(figures(authored([open(1), open(29.9)])).longestRoad).toBeNull();
    expect(figures(authored([open(1), open(30)])).longestRoad).toEqual({
      title: publicMR().title,
      url: MR_URL,
      days: 30,
    });
  });

  it('never takes First commit’s merge request, the year’s first merge', () => {
    const first = publicMR({ title: 'First', createdAt: '2025-06-01T00:00:00Z', mergedAt: '2026-01-02T00:00:00Z' });

    expect(figures(authored([first, open(31, { title: 'Next' })])).longestRoad).toEqual({
      title: 'Next',
      url: MR_URL,
      days: 31,
    });
    expect(figures(authored([first])).longestRoad).toBeNull();
  });

  it('goes to the more recent merge when two took as long', () => {
    const counted = figures(
      authored([
        open(1),
        publicMR({ title: 'Earlier', createdAt: '2026-02-01T00:00:00Z', mergedAt: '2026-03-15T00:00:00Z' }),
        publicMR({ title: 'Later', createdAt: '2026-05-01T00:00:00Z', mergedAt: '2026-06-12T00:00:00Z' }),
      ]),
    );

    expect(counted.longestRoad).toEqual({ title: 'Later', url: MR_URL, days: 42 });
  });

  it('carries no title or address for a change in a private project', () => {
    const counted = figures(
      authored([open(1)], [privateMR({ createdAt: '2026-01-01T00:00:00Z', mergedAt: '2026-03-01T00:00:00Z' })]),
    );

    expect(counted.longestRoad).toEqual({ title: null, url: null, days: 59 });
  });
});

describe('the pipeline marathon', () => {
  const ran = (pipelineCount: number | null, failedJobCount: number | null, more = {}) =>
    publicMR({ mergedAt: '2026-03-01T00:00:00Z', pipelineCount, failedJobCount, ...more });
  const first = publicMR({ mergedAt: '2026-01-02T00:00:00Z', pipelineCount: 50, failedJobCount: 9 });

  it('is the merged change that ran the most pipelines, with its failed jobs', () => {
    const marathon = ran(31, 7, {
      title: 'Marathon',
      webUrl: 'https://gitlab.example/public/project/-/merge_requests/31',
    });
    const counted = figures(authored([first, ran(12, 3), marathon]));

    expect(counted.pipelineMarathon).toEqual({ title: 'Marathon', url: marathon.webUrl, pipelines: 31, failedJobs: 7 });
  });

  it('is left out below ten pipelines, and never taken from First commit’s merge request', () => {
    expect(figures(authored([first, ran(9, 0)])).pipelineMarathon).toBeNull();
    expect(figures(authored([first, ran(10, 0)])).pipelineMarathon).toMatchObject({ pipelines: 10 });
  });

  it('is left out of a run that could not read the pipelines', () => {
    expect(figures(authored([ran(null, null), ran(null, null)])).pipelineMarathon).toBeNull();
  });

  it('passes over the longest road, Boardwalk’s moment, for the next most pipelines', () => {
    const counted = figures(
      authored([
        first,
        ran(40, 2, { title: 'Long road', createdAt: '2026-01-01T00:00:00Z' }),
        ran(14, 1, { title: 'Next' }),
      ]),
    );

    expect(counted.longestRoad).toMatchObject({ title: 'Long road' });
    expect(counted.pipelineMarathon).toEqual({ title: 'Next', url: MR_URL, pipelines: 14, failedJobs: 1 });
  });

  it('goes to the more recent merge on a tie, and names no private change', () => {
    const counted = figures(
      authored(
        [first, ran(20, 0, { title: 'Earlier', mergedAt: '2026-03-01T00:00:00Z' })],
        [
          privateMR({
            createdAt: '2026-03-25T00:00:00Z',
            mergedAt: '2026-04-01T00:00:00Z',
            pipelineCount: 20,
            failedJobCount: 5,
          }),
        ],
      ),
    );

    expect(counted.pipelineMarathon).toEqual({ title: null, url: null, pipelines: 20, failedJobs: 5 });
  });
});

describe('the most discussed change', () => {
  const first = publicMR({ mergedAt: '2026-01-02T00:00:00Z' });
  const discussed = (comments: Record<string, number>, more = {}) =>
    publicMR({
      mergedAt: '2026-03-01T00:00:00Z',
      commentCounts: Object.entries(comments).map(([author, numberOfComments]) => ({ author, numberOfComments })),
      ...more,
    });

  it('is the merged change with the most comments, counting every comment on it, bots’ too', () => {
    const counted = figures(
      authored([
        first,
        discussed({ reader: 4, ada: 4, grace: 4 }, { title: 'Quieter' }),
        discussed(
          { reader: 6, ada: 5, grace: 2, 'gitlab-bot': 3 },
          { title: 'Loudest', webUrl: 'https://gitlab.example/public/project/-/merge_requests/16' },
        ),
      ]),
    );

    expect(counted.mostDiscussed).toEqual({
      title: 'Loudest',
      url: 'https://gitlab.example/public/project/-/merge_requests/16',
      comments: 16,
    });
  });

  it('needs ten comments and two people besides the reader, bots and Duo not counted as people', () => {
    expect(figures(authored([first, discussed({ reader: 3, ada: 3, grace: 3 })])).mostDiscussed).toBeNull();
    expect(figures(authored([first, discussed({ reader: 8, ada: 4, GitLabDuo: 4 })])).mostDiscussed).toBeNull();
    expect(figures(authored([first, discussed({ ada: 5, grace: 5 })])).mostDiscussed).toMatchObject({ comments: 10 });
  });

  it('is only ever a public change, and never First commit’s', () => {
    const many = { ada: 10, grace: 10 };
    const privately = { ...privateMR({ mergedAt: '2026-03-01T00:00:00Z' }), commentCounts: [] };

    expect(figures(authored([discussed(many, { mergedAt: '2026-01-02T00:00:00Z' })])).mostDiscussed).toBeNull();
    expect(figures(authored([first], [privately])).mostDiscussed).toBeNull();
  });

  it('passes over the pipeline marathon for the next most discussed, and goes to the more recent on a tie', () => {
    const counted = figures(
      authored([
        first,
        discussed({ ada: 20, grace: 20 }, { title: 'Marathon', pipelineCount: 30, failedJobCount: 0 }),
        discussed({ ada: 6, grace: 6 }, { title: 'Earlier', mergedAt: '2026-03-01T00:00:00Z' }),
        discussed(
          { ada: 6, grace: 6 },
          { title: 'Later', createdAt: '2026-03-30T00:00:00Z', mergedAt: '2026-04-01T00:00:00Z' },
        ),
      ]),
    );

    expect(counted.pipelineMarathon).toMatchObject({ title: 'Marathon' });
    expect(counted.mostDiscussed).toEqual({ title: 'Later', url: MR_URL, comments: 12 });
  });
});

describe('the issue still open', () => {
  const issue = (commentCount: number, more = {}) => ({
    createdAt: '2026-03-01T00:00:00Z',
    closedAt: null,
    state: 'opened',
    commentCount,
    ...more,
  });
  const ISSUE_URL = 'https://gitlab.example/public/project/-/issues/1';
  const listed = (more = {}) => ({
    title: 'Plan the migration',
    webUrl: ISSUE_URL,
    commentCounts: [],
    ...issue(0, more),
  });

  it('is the year’s open issue with the most comments', () => {
    const counted = figures({
      issues: {
        publicIssues: [
          listed({ commentCount: 30, state: 'closed' }),
          listed({ commentCount: 12, title: 'Quieter' }),
          listed({
            commentCount: 18,
            title: 'Still talking',
            webUrl: 'https://gitlab.example/public/project/-/issues/18',
          }),
        ],
        privateIssues: [],
      },
    });

    expect(counted.stillOpen).toEqual({
      title: 'Still talking',
      url: 'https://gitlab.example/public/project/-/issues/18',
      comments: 18,
    });
  });

  it('is left out below ten comments, and for an issue opened before the year', () => {
    const only = (record: ReturnType<typeof listed>) =>
      figures({ issues: { publicIssues: [record], privateIssues: [] } });

    expect(only(listed({ commentCount: 9 })).stillOpen).toBeNull();
    expect(only(listed({ commentCount: 10 })).stillOpen).toEqual({
      title: 'Plan the migration',
      url: ISSUE_URL,
      comments: 10,
    });
    expect(only(listed({ commentCount: 40, createdAt: '2025-12-31T00:00:00Z' })).stillOpen).toBeNull();
  });

  it('goes to the more recently opened issue on a tie, and names no private one', () => {
    const counted = figures({
      issues: {
        publicIssues: [listed({ commentCount: 14, createdAt: '2026-02-01T00:00:00Z' })],
        privateIssues: [issue(14, { createdAt: '2026-05-01T00:00:00Z' })],
      },
    });

    expect(counted.stillOpen).toEqual({ title: null, url: null, comments: 14 });
  });
});

describe('the issues and comments of the year', () => {
  const issue = (createdAt: string) => ({
    createdAt,
    closedAt: null,
    state: 'opened',
    title: 'Plan the migration',
    webUrl: 'https://gitlab.example/public/project/-/issues/1',
    commentCount: 0,
    commentCounts: [],
  });
  const event = (createdAt: string, action: 'commented' | 'pushed') => ({
    createdAt,
    action,
    projectId: 'p1',
    projectName: 'public/project',
    projectFullPath: 'public/project',
  });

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
