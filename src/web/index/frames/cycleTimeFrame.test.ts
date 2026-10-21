import { describe, expect, it } from 'vitest';
import { cycleTimeBlocks, cycleTimeFrameCopy } from './cycleTimeFrame';

describe('the cycle-time frame copy', () => {
  it('says hours under the figure, a cycle time of 0 included', () => {
    expect(cycleTimeFrameCopy(31, 34).unit).toBe('hours');
    expect(cycleTimeFrameCopy(0, 34).unit).toBe('hours');
  });

  it('names how many merged merge requests the average is over', () => {
    expect(cycleTimeFrameCopy(31, 34).basis).toBe('Based on 34 merged MRs');
  });

  it('says nothing merged rather than averaging over none, because the 0 then is no cycle time', () => {
    expect(cycleTimeFrameCopy(0, 0).basis).toBe('No merged MRs to average yet');
  });

  it('lights the blocks for the hours, labelled so a screen reader hears what they show', () => {
    expect(cycleTimeBlocks({ averageMRCycleTime: 31 })).toEqual({
      value: 31,
      label: 'A grid lit in proportion to 31 hours from opening to merging',
    });
  });
});
