import { describe, expect, it } from 'vitest';
import { FIGURES } from './figureFixtures';
import { totalMergeRequestsBlocks, totalMergeRequestsCopy } from './totalMergeRequestsFrame';

describe('the total merge requests frame copy', () => {
  it('names the merge requests under the figure, and gives the reviews and projects beside it', () => {
    expect(totalMergeRequestsCopy(FIGURES.typical)).toEqual({
      unit: 'merge requests',
      details: [
        { figure: '103', label: 'reviews given' },
        { figure: '9', label: 'projects' },
      ],
    });
  });

  it('lights the blocks for the merge requests shipped, labelled with the figure the copy states', () => {
    expect(totalMergeRequestsBlocks(FIGURES.typical)).toEqual({
      value: 39,
      label: 'A grid lit in proportion to 39 merge requests shipped',
    });
  });
});
