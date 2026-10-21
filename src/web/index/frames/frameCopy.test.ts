import { describe, expect, it } from 'vitest';
import { gridLabel, plural, withheldGridLabel } from './frameCopy';

describe('the frame copy', () => {
  it('names one of a thing in the singular and any other count in the plural', () => {
    expect([0, 1, 2].map((count) => plural(count, 'issue'))).toEqual(['issues', 'issue', 'issues']);
  });

  it('takes an irregular plural', () => {
    expect(plural(2, 'review given', 'reviews given')).toBe('reviews given');
  });

  it('reads a negative count by its size, as a net figure of −1 line is one line', () => {
    expect(plural(-1, 'line')).toBe('line');
  });

  it('labels a grid by the figure it illustrates', () => {
    expect(gridLabel('39 merge requests')).toBe('A grid lit in proportion to 39 merge requests');
  });

  it('labels a withheld grid in one wording, naming what the report leaves out', () => {
    expect(withheldGridLabel('diffStats')).toBe('An unlit grid: this report does not include diff statistics');
  });
});
