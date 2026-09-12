import { describe, expect, it } from 'vitest';
import {
  byProject,
  filterOptions,
  matchingFilter,
  mergeRequestTotals,
  privateSummary,
  type StatsMergeRequest,
} from './mergeRequestStats';

const counted = {
  projectId: 'project/1',
  mergedAt: '2024-03-15T00:00:00Z',
  mergeDurationSeconds: 0,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  commitCount: 0,
};

const listed = (over: Partial<Extract<StatsMergeRequest, { private: false }>> = {}): StatsMergeRequest => ({
  ...counted,
  private: false,
  milestone: null,
  projectName: 'A project',
  title: 'A merge request',
  webUrl: 'https://gitlab.example/mr/1',
  authorUsername: 'someone',
  ...over,
});

const redacted = (over: Partial<Extract<StatsMergeRequest, { private: true }>> = {}): StatsMergeRequest => ({
  ...counted,
  private: true,
  ...over,
});

describe('filterOptions', () => {
  it('offers each month a record merged in, in calendar order', () => {
    const records = [listed(), listed({ mergedAt: '2024-01-02T00:00:00Z' }), listed()];

    expect(filterOptions(records, 'month')).toStrictEqual(['January', 'March']);
  });

  // A private record's merge date is an aggregate, so the month it landed in is a month to filter by.
  it('offers the month a private record merged in', () => {
    expect(filterOptions([redacted({ mergedAt: '2024-05-02T00:00:00Z' })], 'month')).toStrictEqual(['May']);
  });

  it('offers no month for a record still open', () => {
    expect(filterOptions([listed({ mergedAt: null })], 'month')).toStrictEqual([]);
  });

  // A private record's milestone is one redacted placeholder, so it is not projected at all and
  // names none of the reader's.
  it('offers the milestones of public records alone', () => {
    expect(filterOptions([listed({ milestone: '17.0' }), redacted(), listed()], 'milestone')).toStrictEqual(['17.0']);
  });
});

describe('matchingFilter', () => {
  const records = [listed({ milestone: '17.0' }), listed({ mergedAt: '2024-01-02T00:00:00Z' }), redacted()];

  it('keeps every record when the reader has selected nothing', () => {
    expect(matchingFilter(records, 'month', '')).toHaveLength(3);
  });

  it('keeps the records that merged in the month selected', () => {
    expect(matchingFilter(records, 'month', 'January')).toHaveLength(1);
    expect(matchingFilter(records, 'month', 'March')).toHaveLength(2);
  });

  it('keeps the public records under the milestone selected, and no private one', () => {
    expect(matchingFilter(records, 'milestone', '17.0')).toHaveLength(1);
  });
});

describe('mergeRequestTotals', () => {
  it('sums the lines, commits and records across both buckets', () => {
    const totals = mergeRequestTotals([
      listed({ totalLinesAdded: 10, totalLinesDeleted: 4, commitCount: 2 }),
      redacted({ totalLinesAdded: 1, totalLinesDeleted: 1, commitCount: 3, projectId: 'project/2' }),
    ]);

    expect(totals).toStrictEqual({
      totalReviews: 2,
      totalAdditions: 11,
      totalDeletions: 5,
      totalCommits: 5,
      projectCount: 2,
      additionShare: (11 / 16) * 100,
      deletionShare: (5 / 16) * 100,
    });
  });

  it('counts a project once however many merge requests it holds', () => {
    expect(mergeRequestTotals([listed(), listed()]).projectCount).toBe(1);
  });

  // Both bars are drawn at the share, so an unguarded division would put `width: NaN%` on the page
  // and leave them at whatever width the stylesheet last did. The filter reaches this: it offers
  // its months over the whole population while the list is built from the public bucket alone.
  it('takes no proportion of a selection with no lines to divide', () => {
    expect(mergeRequestTotals([])).toMatchObject({ additionShare: 0, deletionShare: 0 });
    expect(mergeRequestTotals([listed()])).toMatchObject({ additionShare: 0, deletionShare: 0 });
  });
});

describe('byProject', () => {
  it('groups the public records under their project, busiest project first', () => {
    const grouped = byProject([
      listed({ projectId: 'quiet' }),
      listed({ projectId: 'busy' }),
      listed({ projectId: 'busy' }),
    ]);

    expect([...grouped.keys()]).toStrictEqual(['busy', 'quiet']);
    expect(grouped.get('busy')).toHaveLength(2);
  });

  // A private record has no name to head a group with; the panel summarises it instead.
  it('leaves the private records out of the listing entirely', () => {
    expect(byProject([redacted()]).size).toBe(0);
  });
});

describe('privateSummary', () => {
  it('counts the private half without naming any of it', () => {
    const summary = privateSummary([
      listed({ totalLinesAdded: 100, commitCount: 9 }),
      redacted({ totalLinesAdded: 3, totalLinesDeleted: 2, commitCount: 1, projectId: 'a' }),
      redacted({ totalLinesAdded: 1, totalLinesDeleted: 0, commitCount: 4, projectId: 'b' }),
    ]);

    expect(summary).toStrictEqual({ count: 2, projectCount: 2, linesChanged: 6, commits: 5 });
  });

  it('has nothing to summarise when the reader has not included private work', () => {
    expect(privateSummary([listed()])).toStrictEqual({ count: 0, projectCount: 0, linesChanged: 0, commits: 0 });
  });
});
