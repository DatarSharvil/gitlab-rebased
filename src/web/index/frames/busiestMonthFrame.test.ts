import { describe, expect, it } from 'vitest';
import { busiestMonthCopy } from './busiestMonthFrame';

describe('the busiest-month frame copy', () => {
  it('leads with the month and cheers a month that had merge requests', () => {
    expect(busiestMonthCopy('March 2026')).toEqual({
      lead: 'Your busiest month was',
      month: 'March 2026',
      cheer: '🔥 You were on fire!',
    });
  });

  it('says there was no busiest month instead of printing N/A, and cheers nothing', () => {
    expect(busiestMonthCopy('N/A')).toEqual({
      lead: 'No month stood out this year',
      month: null,
      cheer: null,
    });
  });
});
