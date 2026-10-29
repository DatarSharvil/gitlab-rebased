import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { StorySources } from './storyFigures';
import { storyYear } from './storyYear';

const merging = (mergedAt: string | null) => ({
  projectId: 'p1',
  projectName: 'public/project',
  title: 'Fix typo in contributor onboarding docs',
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  reviewerUsernames: [],
  commitCounts: [],
  commentCounts: [],
  createdAt: '2025-12-01T00:00:00Z',
  mergedAt,
});

type Authored = StorySources['authoredMergeRequests'];

const authored = (
  publicMergeRequests: Authored['publicMergeRequests'],
  privateMergeRequests: Authored['privateMergeRequests'] = [],
): StorySources => ({
  authoredMergeRequests: { publicMergeRequests, privateMergeRequests },
  reviewedMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  issues: { publicIssues: [], privateIssues: [] },
  epics: { publicEpics: [], privateEpics: [] },
  username: 'reader',
});

describe('the year of the story', () => {
  it('keeps the merges of the UTC year to the millisecond, in the bucket each came from', () => {
    const { merged } = storyYear(
      authored(
        [
          merging('2025-12-31T23:59:59.999Z'),
          merging('2026-01-01T00:00:00.000Z'),
          merging('2027-01-01T00:00:00.000Z'),
          merging(null),
        ],
        [merging('2026-12-31T23:59:59.999Z'), merging('2026-12-31T23:00:00-02:00')],
      ),
      '2026',
      EVERY_CAPABILITY,
    );

    expect(merged).toEqual({
      publicMergeRequests: [merging('2026-01-01T00:00:00.000Z')],
      privateMergeRequests: [merging('2026-12-31T23:59:59.999Z')],
    });
  });

  it('counts the weeks of a past year whole, and of the year in progress up to the day it is read', () => {
    expect(storyYear(authored([]), 2025, EVERY_CAPABILITY, new Date('2026-03-01T00:00:00Z')).weeksSoFar).toBe(365 / 7);
    expect(storyYear(authored([]), 2026, EVERY_CAPABILITY, new Date('2026-01-14T12:00:00Z')).weeksSoFar).toBe(2);
  });
});
