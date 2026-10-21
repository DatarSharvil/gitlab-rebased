import { describe, expect, it } from 'vitest';
import { byMilestoneName, trendSeries } from './trendSeries';

type Dated = { at: string | null; milestone: string | null; lines: number };

const dated = (at: string | null, milestone: string | null = null, lines = 1): Dated => ({ at, milestone, lines });

const reading = { dateOf: (record: Dated) => record.at, milestoneOf: (record: Dated) => record.milestone };

describe('trendSeries', () => {
  it('counts a record in the month of its date, and leaves an undated one out', () => {
    const { categories, data } = trendSeries(
      { authored: [dated('2024-03-15T00:00:00Z'), dated(null)] },
      { view: 'monthly', ...reading },
    );

    expect(categories).toHaveLength(12);
    expect(data.authored[2]).toBe(1);
    expect(data.authored.reduce((total, month) => total + month, 0)).toBe(1);
  });

  it('weighs each record by the weight it is given rather than counting it', () => {
    const records = [dated('2024-03-15T00:00:00Z', '17.0', 40), dated('2024-03-16T00:00:00Z', '17.0', 2)];
    const weightOf = (record: Dated) => record.lines;

    expect(trendSeries({ authored: records }, { view: 'monthly', ...reading, weightOf }).data.authored[2]).toBe(42);
  });

  it('lays every role on one milestone axis, in order, at zero where a role has none', () => {
    expect(
      trendSeries(
        {
          assigned: [dated(null, '16.0'), dated(null, '16.0'), dated(null, '10.0')],
          authored: [dated(null, '9.0'), dated(null)],
        },
        { view: 'milestone', ...reading },
      ),
    ).toStrictEqual({
      categories: ['9.0', '10.0', '16.0'],
      data: { assigned: [0, 1, 2], authored: [1, 0, 0] },
    });
  });
});

describe('byMilestoneName', () => {
  it('orders numbered milestones by the number they start with', () => {
    expect(['17.2', '9.0', '10.1'].sort(byMilestoneName)).toStrictEqual(['9.0', '10.1', '17.2']);
  });

  it('orders the milestones of one release by their minor number', () => {
    expect(['16.10', '16.3', '16.1'].sort(byMilestoneName)).toStrictEqual(['16.1', '16.3', '16.10']);
  });

  it('orders named milestones alphabetically', () => {
    expect(['Backlog', 'Alpha'].sort(byMilestoneName)).toStrictEqual(['Alpha', 'Backlog']);
  });
});
