import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { languagesBlocks, languagesFrameCopy } from './languagesFrame';

describe('the languages frame copy', () => {
  it("counts the leading language's files as the frame's figure", () => {
    expect(languagesFrameCopy(FIGURES.typical.topLanguages).figure).toBe(412);
  });

  it('counts 0 files when there are no languages to rank', () => {
    expect(languagesFrameCopy(EDGE_CASES.noLanguages.topLanguages).figure).toBe(0);
  });

  it('names the leading language under the figure, in the plural', () => {
    expect(languagesFrameCopy(FIGURES.typical.topLanguages).statement).toBe('TypeScript files changed');
  });

  it('names the leading language in the singular at one file', () => {
    expect(languagesFrameCopy(FIGURES.one.topLanguages).statement).toBe('TypeScript file changed');
  });

  it('says only files changed when no language leads', () => {
    expect(languagesFrameCopy(FIGURES.zero.topLanguages).statement).toBe('files changed');
  });

  it('ranks the languages after the leader by name, with their files', () => {
    expect(languagesFrameCopy(FIGURES.typical.topLanguages).runnersUp).toEqual([
      { rank: 2, name: 'Vue', files: '188 files' },
      { rank: 3, name: 'Markdown', files: '64 files' },
      { rank: 4, name: 'Ruby', files: '41 files' },
      { rank: 5, name: 'YAML', files: '23 files' },
      { rank: 6, name: 'CSS', files: '12 files' },
    ]);
  });

  it("groups a runner-up's thousands as the figure does", () => {
    expect(languagesFrameCopy(FIGURES.large.topLanguages).runnersUp[0]?.files).toBe('1,000,000 files');
  });

  it('has a runner-up at one file in the singular', () => {
    expect(
      languagesFrameCopy([
        ['.ts', 2],
        ['.vue', 1],
      ]).runnersUp,
    ).toEqual([{ rank: 2, name: 'Vue', files: '1 file' }]);
  });

  it('has no runners-up with one language or none', () => {
    expect(languagesFrameCopy(EDGE_CASES.oneLanguage.topLanguages).runnersUp).toEqual([]);
    expect(languagesFrameCopy(EDGE_CASES.noLanguages.topLanguages).runnersUp).toEqual([]);
  });

  const blocks = (topLanguages: (typeof FIGURES)['typical']['topLanguages'], diffStats = true) =>
    languagesBlocks({ topLanguages, capabilities: { diffStats } });

  it('lights the blocks for the leading language when diff statistics are there', () => {
    expect(blocks(FIGURES.typical.topLanguages)).toEqual({
      value: 412,
      label: 'A grid lit in proportion to 412 TypeScript files',
    });
    expect(blocks(FIGURES.one.topLanguages).label).toBe('A grid lit in proportion to 1 TypeScript file');
    expect(blocks(FIGURES.large.topLanguages).label).toBe('A grid lit in proportion to 1,000,000 TypeScript files');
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
