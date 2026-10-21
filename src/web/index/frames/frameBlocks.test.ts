import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, withheld } from './figureFixtures';
import {
  busiestMonthBlocks,
  languagesBlocks,
  linesOfCodeBlocks,
  personalityBlocks,
  topProjectBlocks,
} from './frameBlocks';

describe('the blocks a frame lights', () => {
  it('name the busiest month’s merge requests and the month, or no month when none stood out', () => {
    expect(busiestMonthBlocks({ busiestMonth: { month: 'September 2026', count: 1_000_000 } })).toEqual({
      value: 1_000_000,
      label: 'A grid lit in proportion to 1,000,000 merge requests shipped in September 2026',
    });
    expect(busiestMonthBlocks({ busiestMonth: { month: 'N/A', count: 0 } }).label).toBe(
      'A grid lit in proportion to 0 merge requests shipped',
    );
  });

  it('name the top project’s merge requests and the project, or no project when no public project led', () => {
    expect(topProjectBlocks({ mostActiveProject: ['gitlab-rebased', 21] }).label).toBe(
      'A grid lit in proportion to 21 merge requests in gitlab-rebased',
    );
    expect(topProjectBlocks({ mostActiveProject: ['N/A', 0] }).label).toBe(
      'A grid lit in proportion to 0 merge requests',
    );
  });

  it('count the leading language’s files, or no files when no language leads', () => {
    const blocks = (topLanguages: (typeof FIGURES)['typical']['topLanguages']) =>
      languagesBlocks({ topLanguages, capabilities: EVERY_CAPABILITY });
    expect(blocks(FIGURES.typical.topLanguages)).toEqual({
      value: 412,
      label: 'A grid lit in proportion to 412 TypeScript files',
    });
    expect(blocks([])).toEqual({ value: 0, label: 'A grid lit in proportion to 0 files changed' });
  });

  it('count every merge request the reader authored or reviewed for the personality', () => {
    expect(personalityBlocks({ ...FIGURES.typical, capabilities: EVERY_CAPABILITY })).toEqual({
      value: 142,
      label: 'A grid lit in proportion to 142 merge requests authored or reviewed',
    });
  });

  it('stay unlit, and say why, when diff statistics are withheld', () => {
    expect(linesOfCodeBlocks({ totalLinesAdded: 2289, capabilities: withheld('diffStats') })).toEqual({
      value: 0,
      label: 'An unlit grid: this report does not include diff statistics',
    });
  });
});
