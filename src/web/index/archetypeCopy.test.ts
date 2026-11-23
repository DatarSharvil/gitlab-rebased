import { describe, expect, it } from 'vitest';
import { type ArchetypeFigures, archetype } from './archetype';
import { archetypeFigures, builderTypeCopy } from './archetypeCopy';
import { FIXTURES, linesWithheld } from './figureFixtures';
import { shownCopy, spoken } from './phrases';

describe('the figure under each archetype in the panel', () => {
  it('says where the year stands on each archetype, in merge requests and lines', () => {
    expect(archetypeFigures(FIXTURES.mentor.figures)).toEqual({
      guardian: '1.6 reviews per merge request opened',
      mentor: '130 people across 190 merge requests',
      engine: '0.44 merged per active day',
      pioneer: '1.4 lines added per line removed',
      refactorer: '0 of 72 merge requests removed more than they added',
      artisan: '168 lines per merge request',
    });
  });

  it('counts one person and one merge request in the singular', () => {
    expect(archetypeFigures(FIXTURES.minimum.figures)?.mentor).toBe('1 person across 1 merge request');
  });

  it('leaves out a figure that would divide by zero', () => {
    expect(archetypeFigures({ ...FIXTURES.minimum.figures, totalLinesDeleted: 0 })?.pioneer).toBeUndefined();
  });

  it('gives no figures when the run withheld the line counts, as it reads no archetype', () => {
    expect(archetypeFigures(linesWithheld(FIXTURES.mentor).figures)).toBeNull();
  });
});

describe('the line of a reader who leans only a little', () => {
  const weakly = (figures: ArchetypeFigures) => ({
    title: archetype(figures)?.title,
    line: spoken(shownCopy(builderTypeCopy(figures)).body[0] ?? []),
  });

  it('gives a Guardian who reviewed less than they opened their true share, not “more than half”', () => {
    expect(
      weakly({
        totalAuthoredMRs: 100,
        totalReviewedMRs: 80,
        totalMergedMRs: 60,
        totalLinesAdded: 18000,
        totalLinesDeleted: 12000,
        shrinkingMRs: 10,
        uniqueCollaborators: 30,
        activeDays: 200,
      }),
    ).toEqual({
      title: 'The Guardian',
      line: '44% of the changes you touched were someone else’s, and you looked after them.',
    });
  });

  it('gives a Pioneer who removed more than they added the lines added per line removed, not “0.9× more”', () => {
    expect(
      weakly({
        totalAuthoredMRs: 100,
        totalReviewedMRs: 10,
        totalMergedMRs: 20,
        totalLinesAdded: 30000,
        totalLinesDeleted: 33000,
        shrinkingMRs: 3,
        uniqueCollaborators: 1,
        activeDays: 300,
      }),
    ).toEqual({ title: 'The Pioneer', line: 'You added 0.91 lines for every line you removed.' });
  });
});
