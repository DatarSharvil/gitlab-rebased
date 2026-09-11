import { afterEach, describe, expect, it, vi } from 'vitest';
import { speakingGerman } from '../node/testing/locale';
import {
  byPath,
  filterOptions,
  itemTotals,
  matchingFilter,
  privateSummary,
  type StatsEpic,
  type StatsIssue,
  topLabels,
} from './issueEpicStats';

afterEach(() => {
  vi.restoreAllMocks();
});

const countedIssue = {
  issueTypes: ['Authored' as const],
  createdAt: '2024-03-15T00:00:00Z',
  commentCount: 0,
  state: 'opened',
  weight: null,
  milestone: null,
  hasBlockingIssues: false,
  projectId: 'project/1',
};

const listedIssue = (over: Partial<Extract<StatsIssue, { private: false }>> = {}): StatsIssue => ({
  ...countedIssue,
  private: false,
  projectFullPath: 'group/a-project',
  labels: [],
  id: 'issue/1',
  title: 'An issue',
  webUrl: 'https://gitlab.example/issue/1',
  commentCounts: [],
  authorUsername: 'someone',
  ...over,
});

const redactedIssue = (over: Partial<Extract<StatsIssue, { private: true }>> = {}): StatsIssue => ({
  ...countedIssue,
  private: true,
  ...over,
});

const countedEpic = {
  epicTypes: ['Authored' as const],
  createdAt: '2024-03-15T00:00:00Z',
  commentCount: 0,
  state: 'opened',
  groupId: 'group/1',
};

const listedEpic = (over: Partial<Extract<StatsEpic, { private: false }>> = {}): StatsEpic => ({
  ...countedEpic,
  private: false,
  groupFullPath: 'a-group',
  labels: [],
  id: 'epic/1',
  title: 'An epic',
  webUrl: 'https://gitlab.example/epic/1',
  commentCounts: [],
  ...over,
});

const redactedEpic = (over: Partial<Extract<StatsEpic, { private: true }>> = {}): StatsEpic => ({
  ...countedEpic,
  private: true,
  ...over,
});

describe('filterOptions', () => {
  it('offers each month a record opened in, in calendar order', () => {
    const records = [listedIssue(), listedIssue({ createdAt: '2024-01-02T00:00:00Z' }), listedIssue()];

    expect(filterOptions(records, 'month')).toStrictEqual(['January', 'March']);
  });

  // The month a private record opened in is an aggregate, so it is a month to filter by.
  it('offers the month a private record opened in', () => {
    expect(filterOptions([redactedIssue({ createdAt: '2024-05-02T00:00:00Z' })], 'month')).toStrictEqual(['May']);
  });

  it('keeps the months in calendar order under a non-English locale', () => {
    speakingGerman();

    const records = [listedIssue(), listedIssue({ createdAt: '2024-01-02T00:00:00Z' })];

    expect(filterOptions(records, 'month')).toStrictEqual(['Januar', 'März']);
  });

  it('offers each weight an issue carries, lightest first', () => {
    const records = [listedIssue({ weight: 5 }), listedIssue({ weight: 2 }), listedIssue(), listedIssue({ weight: 5 })];

    expect(filterOptions(records, 'weight')).toStrictEqual(['2', '5']);
  });

  // A private issue's weight is an aggregate, unlike a merge request's milestone, so it is offered.
  it('offers the weight and milestone a private issue carries', () => {
    const records = [redactedIssue({ weight: 3, milestone: 'Private milestone' })];

    expect(filterOptions(records, 'weight')).toStrictEqual(['3']);
    expect(filterOptions(records, 'milestone')).toStrictEqual(['Private milestone']);
  });

  it('offers each milestone an issue names, in order', () => {
    const records = [listedIssue({ milestone: '17.1' }), listedIssue(), listedIssue({ milestone: '17.0' })];

    expect(filterOptions(records, 'milestone')).toStrictEqual(['17.0', '17.1']);
  });

  // An epic carries neither, so the two lists it could be filtered by are empty rather than
  // silently the months, which no epic would then match.
  it('offers an epic no weight and no milestone', () => {
    const records = [listedEpic(), redactedEpic()];

    expect(filterOptions(records, 'weight')).toStrictEqual([]);
    expect(filterOptions(records, 'milestone')).toStrictEqual([]);
  });

  // The panel hands one family over at a time, so nothing asks this today. Handed both, the two
  // lists come from the issues among them, which is the population `matchingFilter` then keeps.
  it('reads the weights and milestones of the issues among a mixed population', () => {
    const records = [listedIssue({ weight: 3, milestone: '17.0' }), listedEpic()];

    expect(filterOptions(records, 'weight')).toStrictEqual(['3']);
    expect(filterOptions(records, 'milestone')).toStrictEqual(['17.0']);
    expect(matchingFilter(records, 'weight', '3')).toHaveLength(1);
  });
});

describe('matchingFilter', () => {
  const records = [
    listedIssue({ milestone: '17.0', weight: 3 }),
    listedIssue({ createdAt: '2024-01-02T00:00:00Z' }),
    redactedIssue(),
  ];

  it('keeps every record when the reader has selected nothing', () => {
    expect(matchingFilter(records, 'month', '')).toHaveLength(3);
  });

  it('keeps the records opened in the month selected', () => {
    expect(matchingFilter(records, 'month', 'January')).toHaveLength(1);
    expect(matchingFilter(records, 'month', 'March')).toHaveLength(2);
  });

  it('keeps the issues under the milestone selected', () => {
    expect(matchingFilter(records, 'milestone', '17.0')).toHaveLength(1);
  });

  it('keeps the issues of the weight selected', () => {
    expect(matchingFilter(records, 'weight', '3')).toHaveLength(1);
  });

  it('keeps no epic under a weight or a milestone, which an epic has neither of', () => {
    expect(matchingFilter([listedEpic()], 'weight', '3')).toHaveLength(0);
    expect(matchingFilter([listedEpic()], 'milestone', '17.0')).toHaveLength(0);
  });
});

describe('itemTotals', () => {
  it('counts the records, their comments and their projects across both buckets', () => {
    const totals = itemTotals([
      listedIssue({ commentCount: 4, state: 'opened' }),
      redactedIssue({ commentCount: 2, state: 'closed', projectId: 'project/2' }),
    ]);

    expect(totals).toStrictEqual({
      totalItems: 2,
      totalComments: 6,
      totalWeight: 0,
      stateCount: { opened: 1, closed: 1 },
      blockingIssuesCount: 0,
      projectCount: 2,
    });
  });

  it('counts a project once however many issues it holds', () => {
    expect(itemTotals([listedIssue(), listedIssue()]).projectCount).toBe(1);
  });

  it('counts the group an epic hangs under where an issue counts its project', () => {
    expect(itemTotals([listedEpic(), listedEpic({ groupId: 'group/2' })]).projectCount).toBe(2);
  });

  it('counts the blocked issues of both buckets', () => {
    const totals = itemTotals([
      listedIssue({ hasBlockingIssues: true }),
      redactedIssue({ hasBlockingIssues: true }),
      listedIssue(),
    ]);

    expect(totals.blockingIssuesCount).toBe(2);
  });

  // The weight of a private issue is an aggregate, so it is summed with the rest.
  it('sums the weight of both buckets, unweighted issues counting nothing', () => {
    const totals = itemTotals([listedIssue({ weight: 5 }), redactedIssue({ weight: 2 }), listedIssue()]);

    expect(totals.totalWeight).toBe(7);
  });

  // An epic carries no weight at all, so the figure the epics tab withholds is a zero either way.
  it('sums no weight over epics, which carry none', () => {
    expect(itemTotals([listedEpic(), redactedEpic()]).totalWeight).toBe(0);
  });
});

describe('topLabels', () => {
  // A private record carries no label to tally: labels are content, so the projection keeps them
  // off that bucket entirely. Its other figures are still counted, which is why the two mix here.
  it('tallies the labels of the public records over a population holding both', () => {
    const tally = topLabels([
      listedIssue({ labels: ['bug', 'frontend'] }),
      listedIssue({ labels: ['bug'] }),
      redactedIssue(),
      listedEpic({ labels: ['bug', 'roadmap'] }),
    ]);

    expect(tally).toStrictEqual([
      ['bug', 3],
      ['frontend', 1],
      ['roadmap', 1],
    ]);
  });

  it('names the five busiest labels and no more', () => {
    const records = ['a', 'b', 'c', 'd', 'e', 'f'].map((label) => listedIssue({ labels: [label] }));

    expect(topLabels([...records, listedIssue({ labels: ['f'] })])).toHaveLength(5);
    expect(topLabels([...records, listedIssue({ labels: ['f'] })])[0]).toStrictEqual(['f', 2]);
  });

  it('has nothing to tally where every record is private', () => {
    expect(topLabels([redactedIssue(), redactedEpic()])).toStrictEqual([]);
  });
});

describe('byPath', () => {
  it('groups the public issues under their project, busiest project first', () => {
    const grouped = byPath([
      listedIssue({ projectFullPath: 'group/quiet' }),
      listedIssue({ projectFullPath: 'group/busy' }),
      listedIssue({ projectFullPath: 'group/busy' }),
    ]);

    expect([...grouped.keys()]).toStrictEqual(['group/busy', 'group/quiet']);
    expect(grouped.get('group/busy')).toHaveLength(2);
  });

  it('groups the public epics under their group instead', () => {
    expect([...byPath([listedEpic({ groupFullPath: 'a-group' })]).keys()]).toStrictEqual(['a-group']);
  });

  it('puts the newest record of a project at the top of its group', () => {
    const grouped = byPath([
      listedIssue({ id: 'older', createdAt: '2024-01-02T00:00:00Z' }),
      listedIssue({ id: 'newer', createdAt: '2024-06-02T00:00:00Z' }),
    ]);

    expect(grouped.get('group/a-project')?.map((item) => item.id)).toStrictEqual(['newer', 'older']);
  });

  // A private record has no path to head a group with; the panel summarises it instead.
  it('leaves the private records out of the listing entirely', () => {
    expect(byPath([redactedIssue(), redactedEpic()]).size).toBe(0);
  });
});

describe('privateSummary', () => {
  it('counts the private half without naming any of it', () => {
    expect(privateSummary([listedIssue(), redactedIssue(), redactedEpic()])).toStrictEqual({ count: 2 });
  });

  it('has nothing to summarise when the reader has not included private work', () => {
    expect(privateSummary([listedIssue()])).toStrictEqual({ count: 0 });
  });
});
