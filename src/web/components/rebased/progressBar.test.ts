import { describe, expect, it } from 'vitest';
import { progressShare } from './progressBar';

describe('progressShare', () => {
  it('is the value’s percentage of the max', () => {
    expect(progressShare(25, 200)).toBe(12.5);
  });

  it('stays between 0 and 100', () => {
    expect(progressShare(-3, 10)).toBe(0);
    expect(progressShare(30, 10)).toBe(100);
  });

  it('is 0 when there is nothing to measure against', () => {
    expect(progressShare(5, 0)).toBe(0);
  });
});
