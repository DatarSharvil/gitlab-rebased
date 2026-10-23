import { describe, expect, it } from 'vitest';
import { type ShareCardSources, shareCardFigures } from './shareCard';

const noMergeRequests = { publicMergeRequests: [], privateMergeRequests: [] };

const authoredMR = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'p1',
  projectName: 'public/project',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  fileTypeCounts: [],
  createdAt: '2026-04-01T09:00:00Z',
  mergedAt: null,
  ...overrides,
});

const reviewedMR = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'p2',
  authorUsername: 'someone',
  commentCounts: [],
  createdAt: '2026-04-01T09:00:00Z',
  ...overrides,
});

const sources = (
  story: Record<string, unknown> = {},
  capabilities: ShareCardSources['capabilities'] = { diffStats: true },
): ShareCardSources =>
  ({
    userInfo: { username: 'reader', joinedAt: '2019-03-11T10:00:00Z' },
    capabilities,
    story: {
      authoredMergeRequests: noMergeRequests,
      reviewedMergeRequests: noMergeRequests,
      issues: { publicIssues: [], privateIssues: [] },
      epics: { publicEpics: [], privateEpics: [] },
      ...story,
    },
  }) as unknown as ShareCardSources;

const authored = (...publicMergeRequests: unknown[]) => ({
  authoredMergeRequests: { publicMergeRequests, privateMergeRequests: [] },
});

describe('shareCardFigures', () => {
  it('names whose year it is, which year, and since when', () => {
    const figures = shareCardFigures(sources(), '2026');

    expect(figures.year).toBe('2026');
    expect(figures.face).toMatchObject({ handle: '@reader', since: 'since Mar 2019' });
  });

  it('shows merge requests merged, reviews and the longest streak, and nothing the old card did not', () => {
    const figures = shareCardFigures(
      sources({
        ...authored(
          authoredMR({ createdAt: '2026-04-01T09:00:00Z', mergedAt: '2026-04-01T12:00:00Z' }),
          authoredMR({ createdAt: '2026-04-02T09:00:00Z', mergedAt: '2026-04-02T12:00:00Z' }),
          authoredMR({ createdAt: '2026-04-03T09:00:00Z' }),
        ),
        reviewedMergeRequests: { publicMergeRequests: [reviewedMR()], privateMergeRequests: [] },
      }),
      '2026',
    );

    expect(figures.face.stats).toEqual([
      { id: 'merged', value: '2', label: 'merge requests' },
      { id: 'reviews', value: '1', label: 'review' },
      { id: 'streak', value: '3', unit: 'days', label: 'longest streak' },
    ]);
  });

  it('draws one square of the imprint per merged merge request', () => {
    const merged = authoredMR({ createdAt: '2026-04-01T00:00:00Z', mergedAt: '2026-04-02T06:00:00Z' });

    expect(shareCardFigures(sources(authored(merged, merged, merged)), '2026').art.cells).toHaveLength(3);
    expect(shareCardFigures(sources(), '2026').art.cells).toHaveLength(0);
  });

  it('counts only what merged within the year, in its stats and its imprint', () => {
    const lastYear = authoredMR({ createdAt: '2025-04-01T00:00:00Z', mergedAt: '2025-04-01T08:00:00Z' });
    const thisYear = authoredMR({ createdAt: '2026-04-01T00:00:00Z', mergedAt: '2026-04-01T08:00:00Z' });
    const figures = shareCardFigures(sources(authored(lastYear, thisYear)), '2026');

    expect(figures.face.stats[0]).toEqual({ id: 'merged', value: '1', label: 'merge request' });
    expect(figures.art.cells).toHaveLength(1);
  });

  it('names the archetype on its material, and withholds both when the run read no diff statistics', () => {
    const read = shareCardFigures(sources(), '2026');
    const withheld = shareCardFigures(sources({}, { diffStats: false }), '2026');

    expect(read.face).toMatchObject({ role: 'The Artisan', tagline: 'Detail hunter' });
    expect(read.art.look.material).toBe('artisan');
    expect(withheld.face.role).toBeUndefined();
    expect(withheld.face.tagline).toBeUndefined();
    expect(withheld.art.look.material).toBeNull();
  });
});
