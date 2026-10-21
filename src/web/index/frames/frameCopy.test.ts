import { describe, expect, it } from 'vitest';
import { counted, plural } from './frameCopy';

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

  it('counts a figure grouped as the frame figure is, its noun in the singular at one either way', () => {
    expect(counted(1, 'issue')).toBe('1 issue');
    expect(counted(0, 'issue')).toBe('0 issues');
    expect(counted(1_000_000, 'issue')).toBe('1,000,000 issues');
    expect(counted(-1, 'line')).toBe('-1 line');
    expect(counted(-871, 'line')).toBe('-871 lines');
    expect(counted(2, 'review given', 'reviews given')).toBe('2 reviews given');
  });
});
