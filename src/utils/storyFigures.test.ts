import { describe, expect, it } from 'vitest';
import { type StorySources, storyFigures } from './storyFigures';

const noMergeRequests = { publicMergeRequests: [], privateMergeRequests: [] };
const noIssues = { publicIssues: [], privateIssues: [] };
const noEpics = { publicEpics: [], privateEpics: [] };

// Records carry only the fields the figure under test reads, so overrides are widened here
// rather than at each call site.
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
      issues: { publicIssues: [{}], privateIssues: [{}, {}] },
      epics: { publicEpics: [], privateEpics: [{}] },
    });

    expect(counted.totalAuthoredMRs).toBe(2);
    expect(counted.totalReviewedMRs).toBe(3);
    expect(counted.totalIssues).toBe(3);
    expect(counted.totalEpics).toBe(1);
  });

  // A run that reached no epic writes the family with both buckets empty rather than leaving it
  // out, so this is the shape the count meets, not an absent one.
  it('is zero for a run that reached no epic', () => {
    expect(figures({ epics: { publicEpics: [], privateEpics: [] } }).totalEpics).toBe(0);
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
      ...authored([publicMR({ reviewerUsernames: ['reader', 'gitlab-bot', 'project_8_bot', 'unknown', 'ada'] })]),
      ...reviewed([publicMR({ authorUsername: 'ghost1' })]),
    });

    expect(counted.uniqueCollaborators).toBe(1);
  });

  it('is unmoved by private work, because a collaborator is an identity not an aggregate', () => {
    expect(figures(authored([], [privateMR(), privateMR()])).uniqueCollaborators).toBe(0);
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

  it('has no month to name when nothing merged', () => {
    expect(figures(authored([publicMR({ mergedAt: null })])).busiestMonth).toEqual({ month: 'N/A', count: 0 });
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
  it('counts the days of the reported year and states them as a share of it', () => {
    const counted = figures(
      authored([
        publicMR({ createdAt: '2026-01-01T09:00:00Z', mergedAt: '2026-01-02T09:00:00Z' }),
        publicMR({ createdAt: '2025-12-30T09:00:00Z', mergedAt: null }),
      ]),
    );

    expect(counted.activeDays).toBe(2);
    expect(counted.activeDaysPercent).toBe(1);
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

  it('is zero when nothing merged, rather than a division by no merge requests', () => {
    const counted = figures(authored([publicMR({ mergedAt: null })]));

    expect(counted.averageMRCycleTime).toBe(0);
    expect(counted.totalMergedMRs).toBe(0);
  });
});
