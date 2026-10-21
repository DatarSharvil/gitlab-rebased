import { describe, expect, it } from 'vitest';
import { shareOfYear } from './activeDaysFrame';

describe('the share of the year the active days make', () => {
  it('states the share of the year the days make', () => {
    expect(shareOfYear(187, '2026')).toBe("That's 51% of the year!");
  });

  it('calls a share that rounds to nothing under 1%, not 0%', () => {
    expect(shareOfYear(1, '2026')).toBe("That's under 1% of the year!");
  });

  it('says 0% when there were no active days', () => {
    expect(shareOfYear(0, '2026')).toBe("That's 0% of the year.");
  });

  it('states the whole year when every day was active, in a leap year too', () => {
    expect(shareOfYear(365, '2026')).toBe("That's 100% of the year!");
    expect(shareOfYear(366, '2028')).toBe("That's 100% of the year!");
  });

  it('calls a share that rounds to 100% short of the whole year over 99%, not 100%', () => {
    expect(shareOfYear(364, '2026')).toBe("That's over 99% of the year!");
    expect(shareOfYear(365, '2028')).toBe("That's over 99% of the year!");
  });
});
