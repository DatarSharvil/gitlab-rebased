import { describe, expect, it } from 'vitest';
import { busiestMonthBlocks, busiestMonthCopy } from './busiestMonthFrame';

describe('the busiest-month frame copy', () => {
  it('names one merge request in the singular', () => {
    expect(busiestMonthCopy({ month: 'March 2026', count: 1 }).unit).toBe('merge request shipped');
  });

  it('names a million merge requests in the plural', () => {
    expect(busiestMonthCopy({ month: 'September 2026', count: 1_000_000 }).unit).toBe('merge requests shipped');
  });

  it('leads with the month and cheers a month that had merge requests', () => {
    expect(busiestMonthCopy({ month: 'March 2026', count: 8 })).toMatchObject({
      lead: 'Your busiest month was',
      month: 'March 2026',
      cheer: '🔥 You were on fire!',
    });
  });

  it('says there was no busiest month instead of printing N/A, and cheers nothing', () => {
    expect(busiestMonthCopy({ month: 'N/A', count: 0 })).toMatchObject({
      lead: 'No month stood out this year',
      month: null,
      cheer: null,
    });
  });

  it('lights the blocks for the month’s merge requests, labelled as the figure shows them', () => {
    expect(busiestMonthBlocks({ busiestMonth: { month: 'September 2026', count: 1_000_000 } })).toEqual({
      value: 1_000_000,
      label: 'A grid lit in proportion to 1,000,000 merge requests shipped in September 2026',
    });
    expect(busiestMonthBlocks({ busiestMonth: { month: 'March 2026', count: 1 } }).label).toBe(
      'A grid lit in proportion to 1 merge request shipped in March 2026',
    );
  });

  it('labels the blocks without a month when no month stood out', () => {
    expect(busiestMonthBlocks({ busiestMonth: { month: 'N/A', count: 0 } }).label).toBe(
      'A grid lit in proportion to 0 merge requests shipped',
    );
  });
});
