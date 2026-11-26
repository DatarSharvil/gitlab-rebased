import { describe, expect, it } from 'vitest';
import { type ArchetypeFigures, archetype } from './archetype';
import { archetypeFigures, archetypePanel, builderTypeCopy } from './archetypeCopy';
import { FIXTURES, linesWithheld, ROUTE_CASES } from './figureFixtures';
import { shownCopy, spoken } from './phrases';

describe('the figure under each archetype in the panel', () => {
  it('says where the year stands on each archetype, in merge requests and lines, leaving out the none it removed', () => {
    expect(archetypeFigures(FIXTURES.mentor.figures, 'code')).toEqual({
      guardian: '1.6 reviews per merge request opened',
      mentor: '130 people across 190 merge requests',
      engine: '0.44 merged per active day',
      pioneer: '1.4 lines added per line removed',
      artisan: '168 lines per merge request',
    });
  });

  it('cites no figure the year has none of: no reviews, no people, nothing removed, no lines', () => {
    expect(archetypeFigures(ROUTE_CASES.halfAndHalf.figures, 'code')).toEqual({
      engine: '0.10 merged per active day',
    });
  });

  it('counts one person and one merge request in the singular', () => {
    expect(archetypeFigures(FIXTURES.minimum.figures, 'code').mentor).toBe('1 person across 1 merge request');
  });

  it('leaves out a figure that would divide by zero', () => {
    expect(archetypeFigures({ ...FIXTURES.minimum.figures, totalLinesDeleted: 0 }, 'code').pioneer).toBeUndefined();
  });

  it('gives only the figures that need no line counts when the run withheld them', () => {
    expect(archetypeFigures(linesWithheld(FIXTURES.mentor).figures, 'code')).toEqual({
      guardian: '1.6 reviews per merge request opened',
      mentor: '130 people across 190 merge requests',
      engine: '0.44 merged per active day',
    });
  });
});

describe('the figure under each archetype in the panel, on the collaboration route', () => {
  it('says where a designer stands on each archetype, in what they opened, approved and designed', () => {
    expect(archetypeFigures(ROUTE_CASES.designer.figures, 'collaboration')).toEqual({
      guardian: '2.4 approvals per issue or merge request opened',
      engine: '1.1 contributions per active day',
      pioneer: '5% of contributions opened something',
      artisan: '18% of contributions were design changes',
    });
  });

  it('cites no figure the year has none of: no people, nothing closed, no designs', () => {
    expect(archetypeFigures(ROUTE_CASES.productManager.figures, 'collaboration')).toEqual({
      guardian: '0.05 approvals per issue or merge request opened',
      engine: '1.6 contributions per active day',
      pioneer: '23% of contributions opened something',
      refactorer: '14% of contributions closed or merged something',
    });
  });

  it('counts one person and one comment in the singular', () => {
    const one = { ...ROUTE_CASES.oneComment.figures, uniqueCollaborators: 1 };
    expect(archetypeFigures(one, 'collaboration').mentor).toBe('1 person across 1 comment or approval');
  });
});

describe('the line of a reader who leans below typical', () => {
  const weakly = (figures: ArchetypeFigures) => ({
    title: archetype(figures, 'code').title,
    line: spoken(shownCopy(builderTypeCopy(figures, archetype(figures, 'code'))).body[0] ?? []),
  });

  it('gives a year that leans below typical everywhere the Artisan’s line, on its own merge requests', () => {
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
        contributionsBy: {},
      }),
    ).toEqual({ title: 'The Artisan', line: 'Your changes averaged 630 lines.' });
  });
});

describe('the line of a reader read on the collaboration route', () => {
  const body = (figures: ArchetypeFigures) =>
    shownCopy(builderTypeCopy(figures, archetype(figures, 'collaboration'))).body.map(spoken);

  it('tells a designer, read as the Artisan, of their designs', () => {
    expect(body(ROUTE_CASES.designer.figures)).toEqual([
      '18% of what you did was design work.',
      'An Artisan gives every piece a purpose.',
    ]);
  });

  it('tells a maintainer, read as the Guardian, of their approvals', () => {
    expect(body(ROUTE_CASES.reviewer.figures)[0]).toBe('13 approvals for every issue or merge request you opened.');
  });

  it.each([
    ['a year with one public comment', ROUTE_CASES.oneComment],
    ['a year with nothing public', ROUTE_CASES.private],
  ])('gives %s, which leans nowhere, the Artisan without a figure it does not have', (_, { figures }) => {
    expect(body(figures)).toEqual(['An Artisan gives every piece a purpose.']);
  });
});

describe('the All archetypes panel', () => {
  it('explains a collaboration-route card by the collaboration signals, the Artisan by designs', () => {
    const panel = archetypePanel(ROUTE_CASES.designer.figures, 'collaboration');
    expect(panel.how).toEqual({
      guardian: 'Approves a lot for what they open',
      mentor: 'Works with many people per comment or approval',
      engine: 'Contributes several times each active day',
      pioneer: 'Opens many issues and merge requests',
      refactorer: 'Closes many issues and merge requests',
      artisan: 'Makes design changes',
    });
    expect(panel.figures.artisan).toBe('18% of contributions were design changes');
    expect(panel.workings.join(' ')).not.toMatch(/lines? of code|reviews/);
  });

  it('explains a code-route card by merge requests and lines, as before', () => {
    const panel = archetypePanel(FIXTURES.mentor.figures, 'code');
    expect(panel.how.artisan).toBe('Keeps merge requests small');
    expect(panel.figures.artisan).toBe('168 lines per merge request');
    expect(panel.workings.join(' ')).toMatch(/lines of code/);
  });
});
