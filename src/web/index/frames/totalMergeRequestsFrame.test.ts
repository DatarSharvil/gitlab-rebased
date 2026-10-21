import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { totalMergeRequestsCopy } from './totalMergeRequestsFrame';

describe('the total merge requests frame copy', () => {
  it('names one merge request in the singular, where today’s slide said "1 Merge Requests"', () => {
    expect(totalMergeRequestsCopy(FIGURES.one).unit).toBe('merge request');
  });

  it('names any other count in the plural, zero included', () => {
    expect(totalMergeRequestsCopy(FIGURES.zero).unit).toBe('merge requests');
    expect(totalMergeRequestsCopy(FIGURES.typical).unit).toBe('merge requests');
  });

  it('gives the reviews and projects beside it, each counted in its own number', () => {
    expect(totalMergeRequestsCopy(FIGURES.typical).details).toEqual([
      { figure: '103', label: 'reviews given' },
      { figure: '9', label: 'projects' },
    ]);
  });

  it('puts one review and one project in the singular, where today’s slide said "1 Projects"', () => {
    expect(totalMergeRequestsCopy(FIGURES.one).details).toEqual([
      { figure: '1', label: 'review given' },
      { figure: '1', label: 'project' },
    ]);
    expect(totalMergeRequestsCopy(EDGE_CASES.singleProject).details[1]).toEqual({ figure: '1', label: 'project' });
  });

  it('groups a million with commas as the figure does, whatever the reader’s locale', () => {
    expect(totalMergeRequestsCopy(FIGURES.large).details.map(({ figure }) => figure)).toEqual([
      '1,000,000',
      '1,000,000',
    ]);
  });

  it('labels the visualisation with the figure the copy states, since it is an image and not a chart', () => {
    expect(totalMergeRequestsCopy(FIGURES.typical).visualisationLabel).toBe(
      'A grid lit in proportion to 39 merge requests shipped',
    );
    expect(totalMergeRequestsCopy(FIGURES.one).visualisationLabel).toBe(
      'A grid lit in proportion to 1 merge request shipped',
    );
    expect(totalMergeRequestsCopy(FIGURES.large).visualisationLabel).toBe(
      'A grid lit in proportion to 1,000,000 merge requests shipped',
    );
  });
});
