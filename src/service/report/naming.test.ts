import { describe, expect, it } from 'vitest';
import { missing } from './naming';

describe('what a subject’s address says is missing', () => {
  it('is the year asked for, where it is not held', () => {
    expect(missing('2024', true)).toBe('GitLab Rebased 2024');
    expect(missing('2024', false)).toBe('GitLab Rebased 2024');
  });

  it('is the page, where the address names no year and years are held', () => {
    expect(missing(undefined, true)).toBe('such page');
  });

  it('is any Rebased at all, where no year is held', () => {
    expect(missing(undefined, false)).toBe('GitLab Rebased');
  });
});
