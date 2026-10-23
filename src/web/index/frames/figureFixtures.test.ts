import { describe, expect, it } from 'vitest';
import { archetype } from '../archetype';
import { FIXTURES, type StoryFixture } from './figureFixtures';

describe('the story fixtures', () => {
  it.each([
    ['guardian', 'The Guardian'],
    ['mentor', 'The Mentor'],
    ['engine', 'The Engine'],
    ['pioneer', 'The Pioneer'],
    ['refactorer', 'The Refactorer'],
    ['artisan', 'The Artisan'],
  ] as const)('give the %s the archetype the rules pick for them: %s', (name, title) => {
    expect(archetype(FIXTURES[name].figures)?.title).toBe(title);
  });

  it('start the minimum reader at one merged merge request in one project and month, with no reviews', () => {
    const { figures } = FIXTURES.minimum;
    expect(figures).toMatchObject({
      totalAuthoredMRs: 1,
      totalMergedMRs: 1,
      totalReviewedMRs: 0,
      longestStreak: { days: 1 },
    });
    expect(figures.projectMerges).toHaveLength(1);
    expect(figures.monthlyMerges.filter((merged) => merged > 0)).toHaveLength(1);
  });

  it('have every reader who reviewed move someone forward, so their Lifted frame lights squares', () => {
    for (const { figures } of Object.values(FIXTURES)) {
      expect(figures.movedSomeoneForward, `${figures.totalReviewedMRs} reviews`).toSatisfy((moved: number) =>
        figures.totalReviewedMRs ? moved > 0 && moved < figures.totalReviewedMRs : moved === 0,
      );
    }
  });

  it('withhold the line counts from the sparse reader, who has no collaborator to name', () => {
    const { figures } = FIXTURES.sparse;
    expect(figures).toMatchObject({
      totalLinesAdded: null,
      totalLinesDeleted: null,
      uniqueCollaborators: 0,
      topCollaborators: [],
    });
    expect(figures.projectMerges.some(({ name }) => name === null)).toBe(true);
  });

  it('give the maximum reader a heavy year and the longest project name', () => {
    const { totalAuthoredMRs, totalReviewedMRs, projectMerges } = FIXTURES.maximum.figures;
    expect({ totalAuthoredMRs, totalReviewedMRs }).toEqual({ totalAuthoredMRs: 1412, totalReviewedMRs: 903 });
    expect(projectMerges).toHaveLength(60);
    const nameLength = ({ figures }: StoryFixture) => figures.projectMerges[0]?.name?.length ?? 0;
    expect(nameLength(FIXTURES.maximum)).toBe(Math.max(...Object.values(FIXTURES).map(nameLength)));
  });
});
