import { describe, expect, it } from 'vitest';
import { activeDaysFrameCopy } from './activeDaysFrame';

describe('the active-days frame copy', () => {
  it('counts days in the plural', () => {
    expect(activeDaysFrameCopy(187, 51).unit).toBe('days this year');
  });

  it('counts a single day in the singular', () => {
    expect(activeDaysFrameCopy(1, 0).unit).toBe('day this year');
  });

  it('states the share of the year the days make', () => {
    expect(activeDaysFrameCopy(187, 51).share).toBe("That's 51% of the year!");
  });

  it('calls a share that rounds to nothing under 1%, not 0%', () => {
    expect(activeDaysFrameCopy(1, 0).share).toBe("That's under 1% of the year!");
  });

  it('says 0% when there were no active days', () => {
    expect(activeDaysFrameCopy(0, 0).share).toBe("That's 0% of the year.");
  });

  it('states the whole year when every day was active', () => {
    expect(activeDaysFrameCopy(366, 100).share).toBe("That's 100% of the year!");
  });

  it('labels the visualisation with the days it illustrates', () => {
    expect(activeDaysFrameCopy(187, 51).visualisationLabel).toBe('A grid lit in proportion to 187 active days');
  });

  it('labels the visualisation of a single day in the singular', () => {
    expect(activeDaysFrameCopy(1, 0).visualisationLabel).toBe('A grid lit in proportion to 1 active day');
  });
});
