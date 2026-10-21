import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { withheld } from './figureFixtures';
import { linesOfCodeBlocks, linesOfCodeCopy } from './linesOfCodeFrame';

describe('the lines-of-code frame copy', () => {
  it('names the added lines under the figure, and counts the deleted lines', () => {
    expect(linesOfCodeCopy(2289, 1418)).toMatchObject({ added: 'lines added', deleted: '1,418 lines deleted' });
  });

  it('nets one added against one deleted to no lines', () => {
    expect(linesOfCodeCopy(1, 1).net).toBe('Net impact: 0 lines');
  });

  it('nets more deleted than added to a negative count', () => {
    expect(linesOfCodeCopy(1418, 2289).net).toBe('Net impact: -871 lines');
  });

  it('lights the blocks for the lines added, labelled by them', () => {
    const blocks = (totalLinesAdded: number) => linesOfCodeBlocks({ totalLinesAdded, capabilities: EVERY_CAPABILITY });
    expect(blocks(2289)).toEqual({ value: 2289, label: 'A grid lit in proportion to 2,289 lines added' });
  });

  it('leaves the blocks unlit, and says why, when diff statistics are withheld', () => {
    expect(linesOfCodeBlocks({ totalLinesAdded: 2289, capabilities: withheld('diffStats') })).toEqual({
      value: 0,
      label: 'An unlit grid: this report does not include diff statistics',
    });
  });
});
