import { describe, expect, it } from 'vitest';
import { PROGRESS_ROWS, PROGRESS_ROWS_STYLE, progressBarFillClasses, progressShare } from './progressBar';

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

describe('progressBarFillClasses', () => {
  it('fills with the status colour the variant names', () => {
    expect(progressBarFillClasses('success')).toContain('bg-(--gl-status-success-icon-color)');
    expect(progressBarFillClasses('danger')).toContain('bg-(--gl-status-danger-icon-color)');
  });

  it('grows to its width over the slow duration', () => {
    expect(progressBarFillClasses('info')).toContain('gl-transition-all gl-duration-slow');
  });
});

describe('PROGRESS_ROWS', () => {
  it('lays the rows out as one grid, the label taking what the bar and the widest count leave', () => {
    expect(PROGRESS_ROWS).toMatch(/\bgl-grid\b/);
    expect(PROGRESS_ROWS_STYLE.gridTemplateColumns).toBe('minmax(0, 1fr) auto auto');
  });
});
