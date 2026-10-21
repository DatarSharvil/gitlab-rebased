import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { languageName } from '../../figures/languages';
import { codePersonality } from '../codePersonality';
import { EDGE_CASES, FIGURES, PERSONALITIES, withheld } from './figureFixtures';

const numbersIn = (value: unknown): number[] => {
  if (typeof value === 'number') {
    return [value];
  }
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(numbersIn);
  }
  return [];
};

describe('the figure fixtures', () => {
  it('count every figure at zero, with no month, project or language to name', () => {
    expect(new Set(numbersIn(FIGURES.zero))).toEqual(new Set([0]));
    expect(FIGURES.zero.busiestMonth.month).toBe('N/A');
    expect(FIGURES.zero.mostActiveProject[0]).toBe('N/A');
    expect(FIGURES.zero.topLanguages).toEqual([]);
  });

  it('count every figure at one, so the copy is singular, and round one active day to 0% as storyFigures does', () => {
    const { activeDaysPercent, ...counts } = FIGURES.one;
    expect(new Set(numbersIn(counts))).toEqual(new Set([1]));
    expect(activeDaysPercent).toBe(0);
    expect(FIGURES.one.topLanguages).toHaveLength(1);
  });

  it("carry the mockup's values as the typical year", () => {
    expect(FIGURES.typical).toMatchObject({
      totalAuthoredMRs: 39,
      totalReviewedMRs: 103,
      uniqueCollaborators: 22,
      totalLinesAdded: 2289,
      totalLinesDeleted: 1418,
    });
  });

  it('count every figure at a million, except active days, which stop at every day of the year', () => {
    const { activeDays, activeDaysPercent, ...counts } = FIGURES.large;
    expect(new Set(numbersIn(counts))).toEqual(new Set([1_000_000]));
    expect([activeDays, activeDaysPercent]).toEqual([365, 100]);
  });

  it.each([
    ['guardian', 'The Guardian'],
    ['mentor', 'The Mentor'],
    ['machine', 'The Machine'],
    ['builder', 'The Builder'],
    ['refactorer', 'The Refactorer'],
    ['artisan', 'The Artisan'],
  ] as const)('read as %s to codePersonality, so its frame shows every personality', (name, title) => {
    expect(codePersonality(PERSONALITIES[name]).title).toBe(title);
  });

  it('name each edge case for what makes it one', () => {
    const { typical } = FIGURES;
    expect(EDGE_CASES.negativeNetLines.totalLinesDeleted).toBeGreaterThan(EDGE_CASES.negativeNetLines.totalLinesAdded);
    expect(EDGE_CASES.everyDayActive).toMatchObject({ activeDays: 365, activeDaysPercent: 100 });
    expect(EDGE_CASES.everyDayOfLeapYear).toMatchObject({ activeDays: 366, activeDaysPercent: 100 });
    expect(EDGE_CASES.noBusiestMonth.busiestMonth).toEqual({ month: 'N/A', count: 0 });
    expect(EDGE_CASES.noProject.mostActiveProject).toEqual(['N/A', 0]);
    expect(EDGE_CASES.longProjectName.mostActiveProject[0].length).toBeGreaterThan(60);
    expect(EDGE_CASES.singleProject.uniqueProjects).toBe(1);
    expect(EDGE_CASES.noMergedMRs).toMatchObject({ totalMergedMRs: 0, averageMRCycleTime: 0 });
    expect(EDGE_CASES.zeroCycleTime).toMatchObject({ totalMergedMRs: typical.totalMergedMRs, averageMRCycleTime: 0 });
    expect(EDGE_CASES.noLanguages.topLanguages).toEqual([]);
    expect(EDGE_CASES.oneLanguage.topLanguages).toHaveLength(1);
    for (const [extension] of EDGE_CASES.longLanguageNames.topLanguages) {
      expect(languageName(extension).length).toBeGreaterThanOrEqual(10);
    }
    expect(EDGE_CASES.reviewsWithoutComments).toMatchObject({
      totalReviewedMRs: typical.totalReviewedMRs,
      totalComments: 0,
    });
    expect(EDGE_CASES.moreCommentsThanReviews.totalComments).toBeGreaterThan(
      EDGE_CASES.moreCommentsThanReviews.totalReviewedMRs,
    );
    expect(EDGE_CASES.issuesWithoutEpics).toMatchObject({ totalIssues: typical.totalIssues, totalEpics: 0 });
  });

  it('withhold only the capabilities named, so a frame shows the notice for exactly those', () => {
    expect(withheld('diffStats')).toEqual({ ...EVERY_CAPABILITY, diffStats: false });
    expect(withheld('diffStats', 'epics')).toEqual({ ...EVERY_CAPABILITY, diffStats: false, epics: false });
  });
});
