import { describe, expect, it } from 'vitest';
import { activeDaysBlocks, activeDaysFrameCopy } from './activeDaysFrame';

describe('the active-days frame copy', () => {
  it('counts days in the plural', () => {
    expect(activeDaysFrameCopy(187, '2026').unit).toBe('days this year');
  });

  it('counts a single day in the singular', () => {
    expect(activeDaysFrameCopy(1, '2026').unit).toBe('day this year');
  });

  it('states the share of the year the days make', () => {
    expect(activeDaysFrameCopy(187, '2026').share).toBe("That's 51% of the year!");
  });

  it('calls a share that rounds to nothing under 1%, not 0%', () => {
    expect(activeDaysFrameCopy(1, '2026').share).toBe("That's under 1% of the year!");
  });

  it('says 0% when there were no active days', () => {
    expect(activeDaysFrameCopy(0, '2026').share).toBe("That's 0% of the year.");
  });

  it('states the whole year when every day was active, in a leap year too', () => {
    expect(activeDaysFrameCopy(365, '2026').share).toBe("That's 100% of the year!");
    expect(activeDaysFrameCopy(366, '2028').share).toBe("That's 100% of the year!");
  });

  it('calls a share that rounds to 100% short of the whole year over 99%, not 100%', () => {
    expect(activeDaysFrameCopy(364, '2026').share).toBe("That's over 99% of the year!");
    expect(activeDaysFrameCopy(365, '2028').share).toBe("That's over 99% of the year!");
  });

  it('lights the blocks for the active days, labelled by them', () => {
    expect(activeDaysBlocks({ activeDays: 187 })).toEqual({
      value: 187,
      label: 'A grid lit in proportion to 187 active days',
    });
  });

  it('labels the blocks for a single day in the singular', () => {
    expect(activeDaysBlocks({ activeDays: 1 }).label).toBe('A grid lit in proportion to 1 active day');
  });
});
