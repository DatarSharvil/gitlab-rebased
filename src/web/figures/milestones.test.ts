import { describe, expect, it } from 'vitest';
import { busiestMilestone, byMilestoneName, milestoneAxis } from './milestones';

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

describe('milestoneAxis', () => {
  it('orders the milestones of every series together, each once', () => {
    const series = (...milestones: string[]) => milestones.map((milestone): [string, number] => [milestone, 1]);

    expect(milestoneAxis(series('16.0', '18.0'), series('17.0', '18.0'))).toStrictEqual(['16.0', '17.0', '18.0']);
  });
});

describe('busiestMilestone', () => {
  it('names the milestone with the most in it', () => {
    expect(
      busiestMilestone([
        ['17.0', 2],
        ['17.1', 5],
      ]),
    ).toStrictEqual(['17.1', 5]); // biome-ignore format: the milestone pairs read as a table
  });

  it('keeps the first of two milestones with the same count', () => {
    expect(
      busiestMilestone([
        ['17.0', 5],
        ['17.1', 5],
      ]),
    ).toStrictEqual(['17.0', 5]); // biome-ignore format: the milestone pairs read as a table
  });

  it('names none for a run with no milestones', () => {
    expect(busiestMilestone([])).toStrictEqual(['', 0]);
  });
});
