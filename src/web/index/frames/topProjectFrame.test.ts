import { describe, expect, it } from 'vitest';
import { topProjectBlocks, topProjectFrameCopy } from './topProjectFrame';

describe('the top-project frame copy', () => {
  it('counts one merge request in the singular', () => {
    expect(topProjectFrameCopy(['gitlab-rebased', 1]).noun).toBe('merge request');
  });

  it('counts none, several or a million merge requests in the plural', () => {
    expect(topProjectFrameCopy(['N/A', 0]).noun).toBe('merge requests');
    expect(topProjectFrameCopy(['gitlab-rebased', 21]).noun).toBe('merge requests');
    expect(topProjectFrameCopy(['gitlab-rebased', 1_000_000]).noun).toBe('merge requests');
  });

  it('lights the blocks for the project’s merge requests, labelled with the count and the project', () => {
    expect(topProjectBlocks({ mostActiveProject: ['gitlab-rebased', 1_000_000] })).toEqual({
      value: 1_000_000,
      label: 'A grid lit in proportion to 1,000,000 merge requests in gitlab-rebased',
    });
    expect(topProjectBlocks({ mostActiveProject: ['gitlab-rebased', 1] }).label).toBe(
      'A grid lit in proportion to 1 merge request in gitlab-rebased',
    );
  });

  it('labels the blocks without a project when no public project led', () => {
    expect(topProjectBlocks({ mostActiveProject: ['N/A', 0] }).label).toBe(
      'A grid lit in proportion to 0 merge requests',
    );
  });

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
