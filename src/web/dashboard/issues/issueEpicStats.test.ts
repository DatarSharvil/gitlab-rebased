import { describe, expect, it } from 'vitest';
import {
  issueEpicHighlights,
  itemTotals,
  openedAndClosed,
  type StatsEpic,
  type StatsIssue,
  topLabels,
} from './issueEpicStats';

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
  labels: [],
  title: 'An issue',
  webUrl: 'https://gitlab.example/issue/1',
  ...over,
});

const redactedIssue = (over: Partial<Extract<StatsIssue, { private: true }>> = {}): StatsIssue => ({
  ...countedIssue,
  private: true,
  ...over,
});

const listedEpic = (over: Partial<Extract<StatsEpic, { private: false }>> = {}): StatsEpic => ({
  epicTypes: ['Authored'],
  createdAt: '2024-03-15T00:00:00Z',
  commentCount: 0,
  state: 'opened',
  groupId: 'group/1',
  private: false,
  labels: [],
  title: 'An epic',
  webUrl: 'https://gitlab.example/epic/1',
  ...over,
});

describe('itemTotals', () => {
  it('counts each role, and the closed records, comments, projects, weight and blockers of both buckets', () => {
    expect(
      itemTotals([
        listedIssue({ issueTypes: ['Authored', 'Assigned'], commentCount: 2, weight: 3, state: 'closed' }),
        redactedIssue({ issueTypes: ['Assigned'], commentCount: 1, hasBlockingIssues: true, projectId: 'project/2' }),
        listedIssue({ weight: null }),
      ]),
    ).toEqual({ authored: 2, assigned: 2, closed: 1, comments: 3, places: 2, weight: 3, blocking: 1 });
  });

  it('reads the role of an epic off `epicTypes`, and counts the group it hangs under', () => {
    expect(itemTotals([listedEpic(), listedEpic({ groupId: 'group/2', epicTypes: ['Assigned'] })])).toMatchObject({
      authored: 1,
      assigned: 1,
      places: 2,
    });
  });
});

describe('openedAndClosed', () => {
  it('counts each record once in the month it was opened, split by whether it is closed now', () => {
    const records = [
      listedIssue({ issueTypes: ['Authored', 'Assigned'], state: 'closed' }),
      redactedIssue({ issueTypes: ['Assigned'] }),
      listedIssue({ createdAt: '2024-11-02T00:00:00Z', state: 'closed' }),
    ];

    const figure = openedAndClosed(records, 'monthly');

    expect(figure?.categories).toHaveLength(12);
    expect(figure?.data).toStrictEqual({
      closed: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
      open: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
  });

  it('counts each record in its milestone, and leaves one without a milestone out', () => {
    const records = [
      listedIssue({ milestone: '17.10', state: 'closed' }),
      listedIssue({ milestone: '17.2' }),
      listedIssue({ milestone: '17.2', state: 'closed' }),
      listedIssue({ milestone: null }),
    ];

    expect(openedAndClosed(records, 'milestone')).toStrictEqual({
      categories: ['17.2', '17.10'],
      data: { closed: [1, 1], open: [1, 0] },
    });
  });

  it('has nothing to plot when no record falls in a period', () => {
    expect(openedAndClosed([], 'monthly')).toBeUndefined();
    expect(openedAndClosed([listedIssue({ milestone: null })], 'milestone')).toBeUndefined();
  });
});

describe('topLabels', () => {
  it('tallies the labels of the public records, the five busiest first', () => {
    const records = [
      listedIssue({ labels: ['bug', 'a', 'b', 'c', 'd', 'e'] }),
      listedIssue({ labels: ['bug'] }),
      redactedIssue(),
    ];

    expect(topLabels(records)).toEqual([
      ['bug', 2],
      ['a', 1],
      ['b', 1],
      ['c', 1],
      ['d', 1],
    ]);
  });
});

describe('issueEpicHighlights', () => {
  it('names the public record with the most comments as the hottest', () => {
    const records = [listedIssue({ commentCount: 4, title: 'Hot' }), redactedIssue({ commentCount: 9 })];

    expect(issueEpicHighlights(records, 'issue')[0]).toEqual({
      label: 'Hottest issue',
      named: 'Hot',
      webUrl: 'https://gitlab.example/issue/1',
      figure: '4 comments',
    });
  });

  it('names the milestone with the most authored issues, the first in order on a tie', () => {
    const records = [
      listedIssue({ milestone: '17.1' }),
      listedIssue({ milestone: '17.0' }),
      listedIssue({ milestone: '17.1', issueTypes: ['Assigned'] }),
      redactedIssue({ milestone: 'Private milestone' }),
      listedIssue({ milestone: null }),
    ];

    expect(issueEpicHighlights(records, 'issue')).toEqual([
      { label: 'Busiest milestone', named: '17.0', figure: '1 issue authored' },
    ]);
  });

  it('has nothing to name without comments or milestones', () => {
    expect(issueEpicHighlights([listedEpic()], 'epic')).toEqual([]);
  });
});
