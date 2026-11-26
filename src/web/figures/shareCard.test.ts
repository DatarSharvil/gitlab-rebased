import { describe, expect, it } from 'vitest';
import { publishedCorpus } from '~/cli/published_data_double';
import { storyData } from '../projections/storySources';
import { ACHIEVEMENT_YEAR, AWARDS, ON_GITLAB_COM, SELF_MANAGED } from './achievementFixtures';
import { type ShareCardSources, shareCardFigures } from './shareCard';

type Story = ShareCardSources['story'];
type Authored = Story['authoredMergeRequests']['publicMergeRequests'][number];

const authoredMR = (overrides: Partial<Authored> = {}): Authored => ({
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
  createdAt: '2026-04-01T09:00:00Z',
  mergedAt: null,
  pipelineCount: null,
  failedJobCount: null,
  ...overrides,
});

const reviewedMR = () => ({ authorUsername: 'someone', commentCounts: [], createdAt: '2026-04-01T09:00:00Z' });

const sources = (
  story: Partial<Story> = {},
  capabilities: ShareCardSources['capabilities'] = { diffStats: true },
): ShareCardSources => ({
  userInfo: { username: 'reader', joinedAt: '2019-03-11T10:00:00Z' },
  capabilities,
  story: {
    authoredMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
    reviewedMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
    issues: { publicIssues: [], privateIssues: [] },
    epics: { publicEpics: [], privateEpics: [] },
    ...story,
  },
});

const authored = (...publicMergeRequests: Authored[]) => ({
  authoredMergeRequests: { publicMergeRequests, privateMergeRequests: [] },
});

describe('shareCardFigures', () => {
  it('puts a year of comments’ comments, approvals and contributions on its link preview, not the people it has none of', () => {
    const contributed = (action: 'commented' | 'approved', count: number) =>
      Array.from({ length: count }, (_, day) => ({
        createdAt: `2026-03-${String(day + 1).padStart(2, '0')}T09:00:00Z`,
        action,
        projectId: 'p1',
        projectName: 'public/project',
        projectFullPath: 'public/project',
      }));
    const figures = shareCardFigures(
      sources({
        contributions: {
          publicContributions: [...contributed('commented', 20), ...contributed('approved', 4)],
          privateContributions: [],
        },
      }),
      '2026',
      SELF_MANAGED,
    );

    expect(figures.picks).toEqual(['comments', 'approvals', 'contrib']);
    expect(figures.card.stats).toMatchObject({ comments: 20, approvals: 4 });
  });

  it('names whose year it is and which year', () => {
    const figures = shareCardFigures(sources(), '2026', SELF_MANAGED);

    expect(figures.year).toBe('2026');
    expect(figures.card).toMatchObject({ handle: '@reader' });
  });

  it('shows what shipped and what was reviewed, as the card on screen does', () => {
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
      SELF_MANAGED,
    );

    expect(figures.card.stats).toMatchObject({ mrs: 2, reviews: 1 });
  });

  it('counts only what merged within the year', () => {
    const lastYear = authoredMR({ createdAt: '2025-04-01T00:00:00Z', mergedAt: '2025-04-01T08:00:00Z' });
    const thisYear = authoredMR({ createdAt: '2026-04-01T00:00:00Z', mergedAt: '2026-04-01T08:00:00Z' });
    const { card } = shareCardFigures(sources(authored(lastYear, thisYear)), '2026', SELF_MANAGED);

    expect(card.stats.mrs).toBe(1);
  });

  it('tags a Notable Contributor of the year, on gitlab.com and nowhere else', () => {
    const report = { ...publishedCorpus, awards: AWARDS.contributor };

    expect(shareCardFigures(storyData(report), ACHIEVEMENT_YEAR, ON_GITLAB_COM).card.tag).toBe('Notable Contributor');
    expect(shareCardFigures(storyData(report), ACHIEVEMENT_YEAR, SELF_MANAGED).card.tag).not.toBe(
      'Notable Contributor',
    );
  });

  it('names the archetype, when the run read no diff statistics too', () => {
    const read = shareCardFigures(sources(), '2026', SELF_MANAGED);
    const withheld = shareCardFigures(sources({}, { diffStats: false }), '2026', SELF_MANAGED);

    expect(read.card).toMatchObject({ archetype: 'artisan', role: 'Artisan' });
    expect(withheld.card).toMatchObject({ archetype: 'artisan', role: 'Artisan' });
  });
});
