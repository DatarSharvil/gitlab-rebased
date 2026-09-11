import { describe, expect, it } from 'vitest';
import { busiestMilestone, byMilestoneName } from './milestones';

describe('byMilestoneName', () => {
  // Sorted as text, `9.0` would land after `17.2`.
  it('orders numbered milestones by the number they start with', () => {
    expect(['17.2', '9.0', '10.1'].sort(byMilestoneName)).toStrictEqual(['9.0', '10.1', '17.2']);
  });

  // Only the leading integer is read, so `17.2` and `17.10` tie and the sort is left to break it.
  it('leaves two milestones of one release in the order they arrived', () => {
    expect(['17.10', '17.2'].sort(byMilestoneName)).toStrictEqual(['17.10', '17.2']);
  });

  it('orders named milestones alphabetically', () => {
    expect(['Backlog', 'Alpha'].sort(byMilestoneName)).toStrictEqual(['Alpha', 'Backlog']);
  });
});

describe('busiestMilestone', () => {
  it('names the milestone with the most in it', () => {
    expect(busiestMilestone([['17.0', 2], ['17.1', 5]])).toStrictEqual(['17.1', 5]); // prettier-ignore
  });

  // Ties keep the earlier entry, so the prose does not change on a redraw.
  it('keeps the first of two milestones with the same count', () => {
    expect(busiestMilestone([['17.0', 5], ['17.1', 5]])).toStrictEqual(['17.0', 5]); // prettier-ignore
  });

  it('names none for a run with no milestones', () => {
    expect(busiestMilestone([])).toStrictEqual(['', 0]);
  });
});
