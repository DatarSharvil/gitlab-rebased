import { describe, expect, it } from 'vitest';
import { withheld } from './figureFixtures';
import { linesOfCodeBlocks } from './linesOfCodeFrame';

describe('the lines-of-code frame blocks', () => {
  it('stay unlit, and say why, when diff statistics are withheld', () => {
    expect(linesOfCodeBlocks({ totalLinesAdded: 2289, capabilities: withheld('diffStats') })).toEqual({
      value: 0,
      label: 'An unlit grid: this report does not include diff statistics',
    });
  });
});
