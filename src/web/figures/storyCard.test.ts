import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { type StoryCardSources, storyCardFigures } from './storyCard';

const noRecords = { publicMergeRequests: [], privateMergeRequests: [] };

const authoredMR = (title: string, createdAt: string, mergedAt: string | null, projectName = 'public/project') => ({
  projectId: projectName,
  projectName,
  title,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  fileTypeCounts: [],
  pipelineCount: 0,
  failedJobCount: 0,
  pipelineDuration: 0,
  createdAt,
  mergedAt,
});

const sources = (...publicMergeRequests: ReturnType<typeof authoredMR>[]): StoryCardSources =>
  ({
    authoredMergeRequests: { publicMergeRequests, privateMergeRequests: [] },
    reviewedMergeRequests: noRecords,
    issues: { publicIssues: [], privateIssues: [] },
    epics: { publicEpics: [], privateEpics: [] },
    username: 'reader',
    joinedAt: '2019-05-02T08:00:00Z',
    capabilities: EVERY_CAPABILITY,
  }) as unknown as StoryCardSources;

const privateMR = (projectId: string, createdAt = '2026-02-01T00:00:00Z') => ({
  projectId,
  createdAt,
  mergedAt: null,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  pipelineCount: 0,
  failedJobCount: 0,
  pipelineDuration: 0,
});

describe('the data page’s story card', () => {
  it('names the longest-open merge request of the year, as the story does, its days and title from the one record', () => {
    const { figures } = storyCardFigures(
      sources(
        authoredMR('Long haul', '2025-01-01T00:00:00Z', '2025-01-21T00:00:00Z'),
        authoredMR('Quick fix', '2026-02-01T00:00:00Z', '2026-02-03T00:00:00Z'),
        authoredMR('Slow fix', '2026-02-01T00:00:00Z', '2026-02-05T00:00:00Z'),
      ),
      '2026',
    );

    expect(figures.longestOpen).toEqual({ days: 4, title: 'Slow fix' });
    expect(figures.medianMergeHours).toBe(72);
  });

  it('names the project the most merge requests were authored in, and none when a private one leads', () => {
    const named = storyCardFigures(
      sources(
        authoredMR('One', '2026-02-01T00:00:00Z', null, 'one'),
        authoredMR('Two', '2026-02-01T00:00:00Z', null, 'two'),
        authoredMR('Two again', '2026-02-01T00:00:00Z', null, 'two'),
      ),
      '2026',
    );
    const unnamed = sources();
    unnamed.authoredMergeRequests.privateMergeRequests.push(privateMR('p9'), privateMR('p9'));

    expect(named.figures.topProject).toEqual({ name: 'two', mrs: 2 });
    expect(storyCardFigures(unnamed, '2026').figures.topProject).toEqual({ name: null, mrs: 0 });
  });

  it('counts a project once across authoring and reviewing, a private one too, because the id never leaves', () => {
    const counted = sources(authoredMR('One', '2026-02-01T00:00:00Z', null, 'p1'));
    counted.authoredMergeRequests.privateMergeRequests.push(privateMR('p9'));
    counted.reviewedMergeRequests = {
      publicMergeRequests: [
        { createdAt: '2026-02-01T00:00:00Z', projectId: 'p1', authorUsername: 'ada', commentCounts: [] },
      ],
      privateMergeRequests: [{ createdAt: '2026-02-01T00:00:00Z', projectId: 'p2' }],
    };

    expect(storyCardFigures(counted, '2026').figures.projects).toBe(3);
  });

  it('counts issues and epics, private ones included', () => {
    const counted = sources();
    counted.issues = {
      publicIssues: [],
      privateIssues: [{ createdAt: '2025-12-01T00:00:00Z', closedAt: null, state: 'opened', commentCount: 0 }],
    };
    counted.epics = { publicEpics: [], privateEpics: [{ createdAt: '2025-12-01T00:00:00Z', closedAt: null }] };

    expect(storyCardFigures(counted, '2026').figures).toMatchObject({ issues: 1, epics: 1 });
  });
});
