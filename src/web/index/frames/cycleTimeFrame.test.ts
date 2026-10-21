import { describe, expect, it } from 'vitest';
import { cycleTimeBlocks, cycleTimeFrameCopy } from './cycleTimeFrame';

describe('the cycle-time frame copy', () => {
  it('says hours under the figure, and hour at exactly 1', () => {
    expect(cycleTimeFrameCopy(31, 34).unit).toBe('hours');
    expect(cycleTimeFrameCopy(1, 1).unit).toBe('hour');
    expect(cycleTimeFrameCopy(0, 34).unit).toBe('hours');
  });

  it('names how many merged merge requests the average is over, singular at 1', () => {
    expect(cycleTimeFrameCopy(31, 34).basis).toBe('Based on 34 merged MRs');
    expect(cycleTimeFrameCopy(1, 1).basis).toBe('Based on 1 merged MR');
  });

  it('groups a large count the way the figure does', () => {
    expect(cycleTimeFrameCopy(1_000_000, 1_000_000).basis).toBe('Based on 1,000,000 merged MRs');
  });

  it('says nothing merged rather than averaging over none, because the 0 then is no cycle time', () => {
    expect(cycleTimeFrameCopy(0, 0).basis).toBe('No merged MRs to average yet');
  });

  it('lights the blocks for the hours, labelled so a screen reader hears what they show', () => {
    expect(cycleTimeBlocks({ averageMRCycleTime: 31 })).toEqual({
      value: 31,
      label: 'A grid lit in proportion to 31 hours from opening to merging',
    });
    expect(cycleTimeBlocks({ averageMRCycleTime: 1 }).label).toBe(
      'A grid lit in proportion to 1 hour from opening to merging',
    );
    expect(cycleTimeBlocks({ averageMRCycleTime: 1_000_000 }).label).toBe(
      'A grid lit in proportion to 1,000,000 hours from opening to merging',
    );
  });
});
