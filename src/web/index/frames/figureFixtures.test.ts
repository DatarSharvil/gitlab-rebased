import { describe, expect, it } from 'vitest';
import { daysInYear } from '../../figures/activity';
import { archetype } from '../archetype';
import { FIXTURE_YEAR, FIXTURES } from './figureFixtures';

describe('the story fixtures', () => {
  it.each([
    ['guardian', 'The Guardian'],
    ['mentor', 'The Mentor'],
    ['engine', 'The Engine'],
    ['pioneer', 'The Pioneer'],
    ['refactorer', 'The Refactorer'],
    ['artisan', 'The Artisan'],
  ] as const)('give the %s the archetype the rules pick for them: %s', (name, title) => {
    expect(archetype(FIXTURES[name].figures).title).toBe(title);
  });

  it('start the minimum reader at one merged merge request in one project and month, with no reviews', () => {
    const { figures } = FIXTURES.minimum;
    expect(figures).toMatchObject({
      totalAuthoredMRs: 1,
      totalMergedMRs: 1,
      uniqueProjects: 1,
      totalReviewedMRs: 0,
      longestStreak: { days: 1 },
    });
    expect(figures.projectMerges).toHaveLength(1);
    expect(figures.monthlyMerges.filter((merged) => merged > 0)).toHaveLength(1);
  });

  it('withhold private work and diff statistics from the sparse reader, who has no collaborator to name', () => {
    const { capabilities, figures } = FIXTURES.sparse;
    expect(capabilities).toMatchObject({ privateWork: false, diffStats: false });
    expect(figures).toMatchObject({ uniqueCollaborators: 0, topCollaborators: [] });
    expect(figures.projectMerges.some(({ name }) => name === null)).toBe(true);
  });

  it('give the maximum reader a heavy year and the longest project name', () => {
    const { totalAuthoredMRs, uniqueProjects, totalReviewedMRs, mostActiveProject } = FIXTURES.maximum.figures;
    expect({ totalAuthoredMRs, uniqueProjects, totalReviewedMRs }).toEqual({
      totalAuthoredMRs: 1412,
      uniqueProjects: 60,
      totalReviewedMRs: 903,
    });
    expect(FIXTURES.maximum.figures.projectMerges).toHaveLength(60);
    const longest = Math.max(...Object.values(FIXTURES).map((f) => f.figures.mostActiveProject[0].length));
    expect(mostActiveProject[0].length).toBe(longest);
  });

  it('hold no placeholder value such as a round million', () => {
    const numbers = (value: unknown): number[] =>
      typeof value === 'number'
        ? [value]
        : typeof value === 'object' && value
          ? Object.values(value).flatMap(numbers)
          : [];
    const values = Object.values(FIXTURES).flatMap(({ figures }) => numbers(figures));
    expect(values.filter((value) => value >= 1_000_000)).toEqual([]);
  });

  const readers = Object.entries(FIXTURES);

  const monthOf = (month: string): number => new Date(`1 ${month}`).getMonth();

  it.each(readers)("split the %s reader's merged merge requests across projects and months", (_, { figures }) => {
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    expect(sum(figures.projectMerges.map(({ merged }) => merged))).toBe(figures.totalMergedMRs);
    expect(sum(figures.monthlyMerges)).toBe(figures.totalMergedMRs);
    expect(figures.monthlyMerges).toHaveLength(12);
    expect(figures.projectMerges.length).toBeLessThanOrEqual(figures.uniqueProjects);
  });

  it.each(readers)("split the %s reader's reviews across the months", (_, { figures }) => {
    expect(figures.monthlyReviews.reduce((total, value) => total + value, 0)).toBe(figures.totalReviewedMRs);
    expect(figures.monthlyReviews).toHaveLength(12);
  });

  it.each(readers)("rank the %s reader's projects by merges, unnamed last, then by name", (_, { figures }) => {
    const ranked = [...figures.projectMerges].sort(
      (a, b) =>
        b.merged - a.merged ||
        (a.name === null ? 1 : 0) - (b.name === null ? 1 : 0) ||
        (a.name ?? '').localeCompare(b.name ?? ''),
    );
    expect(figures.projectMerges).toEqual(ranked);
    const [top] = figures.projectMerges;
    expect(top.name).toBe(figures.mostActiveProject[0]);
    expect(top.merged).toBeLessThanOrEqual(figures.mostActiveProject[1]);
  });

  it.each(readers)("peak the %s reader's months at the busiest month", (_, { figures }) => {
    const { month, count } = figures.busiestMonth;
    expect(Math.max(...figures.monthlyMerges)).toBe(count);
    expect(figures.monthlyMerges[monthOf(month)]).toBe(count);
    expect(figures.firstMergedOn?.startsWith(`${FIXTURE_YEAR}-`)).toBe(true);
    const firstMonth = figures.monthlyMerges.findIndex((merged) => merged > 0);
    expect(Number(figures.firstMergedOn?.slice(5, 7)) - 1).toBe(firstMonth);
  });

  it.each(readers)("keep the %s reader's merge speeds in order", (_, { figures }) => {
    const { fastestMergeHours, medianMergeHours, medianOpenDays, averageMRCycleTime, longestOpen } = figures;
    expect(fastestMergeHours).not.toBeNull();
    expect(medianMergeHours).not.toBeNull();
    expect(fastestMergeHours).toBeLessThanOrEqual(medianMergeHours as number);
    expect(medianMergeHours).toBeLessThanOrEqual(averageMRCycleTime);
    expect(medianOpenDays).toBeCloseTo((medianMergeHours as number) / 24, 2);
    expect(longestOpen?.days).toBeGreaterThanOrEqual(averageMRCycleTime / 24);
    expect(figures.mergesPerWeek).toBeCloseTo(figures.totalMergedMRs / (daysInYear(FIXTURE_YEAR) / 7), 2);
  });

  it.each(readers)("fit the %s reader's streaks inside their active days", (_, { figures }) => {
    const streak = figures.longestStreak;
    expect(streak).not.toBeNull();
    const { days, from, to } = streak as NonNullable<typeof streak>;
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1).toBe(days);
    expect(days).toBeLessThanOrEqual(figures.activeDays);
    expect(figures.medianStreakDays).toBeLessThanOrEqual(days);
  });

  it.each(readers)("name no more of the %s reader's collaborators than they have", (_, { figures }) => {
    const { topCollaborators, uniqueCollaborators } = figures;
    expect(topCollaborators.length).toBeLessThanOrEqual(Math.min(9, uniqueCollaborators));
    const exchanges = topCollaborators.map((person) => person.exchanges);
    expect(exchanges).toEqual([...exchanges].sort((a, b) => b - a));
  });
});
