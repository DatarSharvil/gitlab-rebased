import { describe, expect, it } from 'vitest';
import { contributionLevel } from './contributionLevels';

describe('contributionLevel', () => {
  it.each([
    [1, 1],
    [9, 1],
    [10, 2],
    [19, 2],
    [20, 3],
    [29, 3],
    [30, 4],
    [250, 4],
  ])('shades a day of %i contributions at level %i, as GitLab’s calendar does', (count, level) => {
    expect(contributionLevel(count)).toBe(level);
  });
});
