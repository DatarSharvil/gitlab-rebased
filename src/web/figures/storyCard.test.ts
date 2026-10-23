import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { type StoryCardSources, storyCardFigures } from './storyCard';

const noRecords = { publicMergeRequests: [], privateMergeRequests: [] };

const authoredMR = (title: string, createdAt: string, mergedAt: string) => ({
  projectId: 'p1',
  projectName: 'public/project',
  projectFullPath: 'public/project',
  title,
  webUrl: 'https://gitlab.example.com/public/project/-/merge_requests/1',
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

describe('the data page’s story card', () => {
  it('names the longest-open merge request of every merge the run read, its days and title from the one record', () => {
    const { figures } = storyCardFigures(
      sources(
        authoredMR('Long haul', '2025-01-01T00:00:00Z', '2025-01-21T00:00:00Z'),
        authoredMR('Quick fix', '2026-02-01T00:00:00Z', '2026-02-03T00:00:00Z'),
      ),
      '2026',
    );

    expect(figures.longestOpen).toEqual({ days: 20, title: 'Long haul' });
    expect(figures.medianMergeHours).toBe(264);
  });
});
