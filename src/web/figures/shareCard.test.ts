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
    userInfo: { username: 'reader' },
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
  it('names whose year it is and which year', () => {
    expect(shareCardFigures(sources(), '2026')).toMatchObject({ username: 'reader', year: '2026' });
  });

  it('counts the merge requests authored and reviewed, and the comments the subject left', () => {
    const figures = shareCardFigures(
      sources({
        ...authored(authoredMR(), authoredMR()),
        reviewedMergeRequests: {
          publicMergeRequests: [
            reviewedMR({
              commentCounts: [
                { author: 'reader', numberOfComments: 4 },
                { author: 'someone', numberOfComments: 9 },
              ],
            }),
          ],
          privateMergeRequests: [reviewedMR()],
        },
      }),
      '2026',
    );

    expect(figures).toMatchObject({ mergeRequests: 2, reviews: 2, comments: 4 });
  });

  it('measures the longest run of consecutive active days', () => {
    const figures = shareCardFigures(
      sources(
        authored(
          authoredMR({ createdAt: '2026-04-01T09:00:00Z' }),
          authoredMR({ createdAt: '2026-04-02T09:00:00Z' }),
          authoredMR({ createdAt: '2026-04-03T09:00:00Z' }),
          authoredMR({ createdAt: '2026-04-10T09:00:00Z' }),
        ),
      ),
      '2026',
    );

    expect(figures.longestStreakDays).toBe(3);
  });

  it('averages the hours to merge, and has no average with nothing merged', () => {
    const merged = authoredMR({ createdAt: '2026-04-01T00:00:00Z', mergedAt: '2026-04-02T06:00:00Z' });

    expect(shareCardFigures(sources(authored(merged)), '2026').averageMergeHours).toBe(30);
    expect(shareCardFigures(sources(authored(authoredMR())), '2026').averageMergeHours).toBeNull();
  });

  it('names the code personality, and withholds it when the run read no diff statistics', () => {
    expect(shareCardFigures(sources(), '2026').archetype).toBe('The Artisan');
    expect(shareCardFigures(sources({}, { diffStats: false }), '2026').archetype).toBeNull();
  });
});
