import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { languagesBlocks, languagesFrameCopy } from './languagesFrame';

describe('the languages frame copy', () => {
  it('counts and names the leading language, then ranks the rest by name with their files', () => {
    expect(languagesFrameCopy(FIGURES.typical.topLanguages)).toEqual({
      figure: 412,
      statement: 'TypeScript files changed',
      runnersUp: [
        { rank: 2, name: 'Vue', files: '188 files' },
        { rank: 3, name: 'Markdown', files: '64 files' },
        { rank: 4, name: 'Ruby', files: '41 files' },
        { rank: 5, name: 'YAML', files: '23 files' },
        { rank: 6, name: 'CSS', files: '12 files' },
      ],
    });
  });

  it('counts 0 files changed, with no runners-up, when no language leads', () => {
    expect(languagesFrameCopy(EDGE_CASES.noLanguages.topLanguages)).toEqual({
      figure: 0,
      statement: 'files changed',
      runnersUp: [],
    });
  });

  it('has no runners-up with one language', () => {
    expect(languagesFrameCopy(EDGE_CASES.oneLanguage.topLanguages).runnersUp).toEqual([]);
  });

  const blocks = (topLanguages: (typeof FIGURES)['typical']['topLanguages'], diffStats = true) =>
    languagesBlocks({ topLanguages, capabilities: { diffStats } });

  it('lights the blocks for the leading language when diff statistics are there', () => {
    expect(blocks(FIGURES.typical.topLanguages)).toEqual({
      value: 412,
      label: 'A grid lit in proportion to 412 TypeScript files',
    });
  });

  it('labels the blocks by no files changed when no language leads', () => {
    expect(blocks([])).toEqual({ value: 0, label: 'A grid lit in proportion to 0 files changed' });
  });

  it('leaves the blocks unlit, and says why, when diff statistics are withheld', () => {
    expect(blocks(FIGURES.typical.topLanguages, false)).toEqual({
      value: 0,
      label: 'An unlit grid: this report does not include diff statistics',
    });
  });
});
