import { describe, expect, it } from 'vitest';
import { recomputedDurationsInHours } from '../../figures/mergeRequestDurations';
import {
  type AuthoredMergeRequest,
  formatDuration,
  mergeRequestHighlights,
  mergeRequestTotals,
  mergeRequestTrend,
  type ReviewedMergeRequest,
  sizeAgainstTime,
} from './mergeRequestStats';

const HOUR = 3_600_000;

const merged = (hours: number) => new Date(Date.parse('2024-03-01T00:00:00Z') + hours * HOUR).toISOString();

type Over = { lines?: number; hours?: number; comments?: number[]; title?: string; projectId?: string };

const counted = ({ lines = 10, hours = 24, projectId = 'project/1' }: Over) => ({
  projectId,
  createdAt: '2024-03-01T00:00:00Z',
  mergedAt: merged(hours),
  milestone: null,
  totalLinesAdded: lines,
  totalLinesDeleted: 0,
  commitCount: 1,
});

const authored = (over: Over = {}): AuthoredMergeRequest => ({
  ...counted(over),
  private: false,
  title: over.title ?? 'A merge request',
  webUrl: `https://gitlab.example/mr/${over.title ?? 1}`,
  commentCounts: (over.comments ?? []).map((numberOfComments) => ({ numberOfComments })),
});

const privately = (over: Over = {}): AuthoredMergeRequest => ({ ...counted(over), private: true });

const reviewed = (over: Over = {}): ReviewedMergeRequest => authored(over);

const highlight = (label: string, mergeRequests: AuthoredMergeRequest[], reviews: ReviewedMergeRequest[] = []) =>
  mergeRequestHighlights(mergeRequests, reviews, true).find((found) => found.label === label);

describe('mergeRequestTotals', () => {
  it('counts both roles, the commits and lines of the authored ones, and every project either touched', () => {
    expect(
      mergeRequestTotals(
        [authored({ lines: 5 }), privately({ lines: 7, projectId: 'project/2' })],
        [reviewed({ lines: 100, projectId: 'project/3' })],
      ),
    ).toEqual({ authored: 2, reviewed: 1, commits: 2, projects: 3, added: 12, deleted: 0 });
  });
});

describe('mergeRequestTrend', () => {
  it('leaves an unmerged merge request out of the milestone view as the monthly one does', () => {
    const open = { ...authored(), mergedAt: null, milestone: '17.0' };
    const total = (view: 'monthly' | 'milestone') =>
      mergeRequestTrend([open, { ...authored(), milestone: '17.0' }], [], view, 'count').data.authored.reduce(
        (sum, month) => sum + month,
      );

    expect([total('monthly'), total('milestone')]).toEqual([1, 1]);
  });
});

describe('sizeAgainstTime', () => {
  it('plots each merged merge request at its lines changed against its hours to merge, sized by its commits', () => {
    expect(sizeAgainstTime([{ ...authored({ lines: 40, hours: 6, title: 'Big' }), commitCount: 3 }], true)).toEqual([
      { size: 40, hours: 6, commits: 3, caption: 'Big' },
    ]);
  });

  it('sizes by commits when the report has no diff statistics', () => {
    expect(sizeAgainstTime([{ ...authored({ lines: 0, hours: 2 }), commitCount: 4 }], false)).toMatchObject([
      { size: 4, hours: 2, commits: 4 },
    ]);
  });

  it('names a private merge request by where it is', () => {
    expect(sizeAgainstTime([privately()], true)).toMatchObject([{ caption: 'In a private project' }]);
  });

  it('leaves out a merge request that is not merged', () => {
    expect(sizeAgainstTime([{ ...authored(), mergedAt: null }], true)).toEqual([]);
  });
});

describe('mergeRequestHighlights', () => {
  it('names the authored merge request with the most lines changed as the biggest', () => {
    expect(highlight('Biggest', [authored({ lines: 3 }), authored({ lines: 9, title: 'Big' })])).toEqual({
      label: 'Biggest',
      named: 'Big',
      webUrl: 'https://gitlab.example/mr/Big',
      figure: '9 lines changed',
    });
  });

  it('names the smallest above 0 lines', () => {
    expect(highlight('Smallest', [authored({ lines: 0 }), authored({ lines: 2, title: 'Small' })])?.named).toBe(
      'Small',
    );
  });

  it('counts the merge requests that tie for smallest rather than picking one', () => {
    expect(highlight('Smallest', [authored({ lines: 1 }), privately({ lines: 1 }), authored({ lines: 4 })])).toEqual({
      label: 'Smallest',
      figure: '2 merge requests changed just 1 line',
    });
  });

  it('names a private pick by where it is, with its figure', () => {
    expect(highlight('Biggest', [authored({ lines: 3 }), privately({ lines: 50 })])).toEqual({
      label: 'Biggest',
      named: 'In a private project',
      figure: '50 lines changed',
    });
  });

  it('names the quickest by the time from created to merged, and the slowest as the gauge’s slowest bar does', () => {
    const mergeRequests = [authored({ hours: 5 }), authored({ hours: 0.5, title: 'Quick' }), privately({ hours: 300 })];
    const gauge = recomputedDurationsInHours({
      publicMergeRequests: mergeRequests.filter((mr) => !mr.private),
      privateMergeRequests: mergeRequests.filter((mr) => mr.private),
    });

    expect(highlight('Quickest', mergeRequests)).toMatchObject({ named: 'Quick', figure: 'merged in 30m' });
    expect(highlight('Slowest', mergeRequests)).toMatchObject({
      named: 'In a private project',
      figure: 'merged in 12d 12h',
    });
    expect(formatDuration(gauge[gauge.length - 1])).toBe('12d 12h');
  });

  it('names the most discussed by the comments summed over everybody, among public ones alone', () => {
    const mergeRequests = [authored({ comments: [2, 3], title: 'Talked' }), authored({ comments: [4] })];

    expect(highlight('Most discussed', [...mergeRequests, privately()])).toEqual({
      label: 'Most discussed',
      named: 'Talked',
      webUrl: 'https://gitlab.example/mr/Talked',
      figure: '5 comments',
    });
    expect(highlight('Most discussed', [authored()])).toBeUndefined();
  });

  it('names the reviewed merge request with the most lines changed as the largest review', () => {
    expect(
      highlight('Largest review', [authored({ lines: 500 })], [reviewed({ lines: 80, title: 'Review' })])?.named,
    ).toBe('Review');
  });

  it('leaves out every pick by lines changed when the report has no diff statistics', () => {
    const labels = mergeRequestHighlights([authored({ comments: [1] })], [reviewed()], false).map(({ label }) => label);

    expect(labels).toEqual(['Quickest', 'Slowest', 'Most discussed']);
  });
});
