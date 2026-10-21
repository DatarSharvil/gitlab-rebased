import { describe, expect, it } from 'vitest';
import { linesOfCodeCopy } from './linesOfCodeFrame';

describe('the lines-of-code frame copy', () => {
  it('names a single added line in the singular', () => {
    expect(linesOfCodeCopy(1, 1).added).toBe('line added');
  });

  it('counts deleted lines with thousands grouped, as the figure is', () => {
    expect(linesOfCodeCopy(2289, 1418).deleted).toBe('1,418 lines deleted');
  });

  it('nets one added against one deleted to no lines', () => {
    expect(linesOfCodeCopy(1, 1).net).toBe('Net impact: 0 lines');
  });

  it('nets more deleted than added to a negative count', () => {
    expect(linesOfCodeCopy(1418, 2289).net).toBe('Net impact: -871 lines');
  });

  it('names a net of one line, either way, in the singular', () => {
    expect([linesOfCodeCopy(2, 1).net, linesOfCodeCopy(1, 2).net]).toEqual([
      'Net impact: 1 line',
      'Net impact: -1 line',
    ]);
  });

  it('describes the visualisation by the lines added it illustrates', () => {
    expect([linesOfCodeCopy(1, 1).visualisationLabel, linesOfCodeCopy(1_000_000, 0).visualisationLabel]).toEqual([
      'A grid lit in proportion to 1 line added',
      'A grid lit in proportion to 1,000,000 lines added',
    ]);
  });
});
