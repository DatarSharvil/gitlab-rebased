import { describe, expect, it } from 'vitest';
import { topProjectFrameCopy } from './topProjectFrame';

describe('the top-project frame copy', () => {
  it('leads with the project that led the year', () => {
    expect(topProjectFrameCopy(['gitlab-rebased', 21])).toMatchObject({
      lead: 'Your #1 project was',
      project: 'gitlab-rebased',
    });
  });

  it('says no project led, rather than naming one N/A, when no public project led', () => {
    expect(topProjectFrameCopy(['N/A', 0])).toMatchObject({ lead: 'No project led your year', project: null });
  });
});
