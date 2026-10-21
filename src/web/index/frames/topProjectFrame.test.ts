import { describe, expect, it } from 'vitest';
import { topProjectFrameCopy } from './topProjectFrame';

describe('the top-project frame copy', () => {
  it('counts one merge request in the singular', () => {
    expect(topProjectFrameCopy(['gitlab-rebased', 1]).noun).toBe('merge request');
  });

  it('counts none, several or a million merge requests in the plural', () => {
    expect(topProjectFrameCopy(['N/A', 0]).noun).toBe('merge requests');
    expect(topProjectFrameCopy(['gitlab-rebased', 21]).noun).toBe('merge requests');
    expect(topProjectFrameCopy(['gitlab-rebased', 1_000_000]).noun).toBe('merge requests');
  });

  it('labels the visualisation with the grouped count and the project', () => {
    expect(topProjectFrameCopy(['gitlab-rebased', 1_000_000]).visualisationLabel).toBe(
      'A grid lit in proportion to 1,000,000 merge requests in gitlab-rebased',
    );
    expect(topProjectFrameCopy(['gitlab-rebased', 1]).visualisationLabel).toBe(
      'A grid lit in proportion to 1 merge request in gitlab-rebased',
    );
  });

  it('labels the visualisation without a project when no public project led', () => {
    expect(topProjectFrameCopy(['N/A', 0]).visualisationLabel).toBe('A grid lit in proportion to 0 merge requests');
  });
});
