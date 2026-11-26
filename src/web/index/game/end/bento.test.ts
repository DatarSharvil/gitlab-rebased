import { describe, expect, it } from 'vitest';
import {
  COLLABORATION_CASES,
  EDGE_CASES,
  FIXTURE_YEAR,
  FIXTURES,
  ROUTE_CASES,
  type StoryFixture,
} from '../../figureFixtures';
import { runPlan } from '../../runPlan';
import { bento } from './bento';

const card = {
  ...runPlan(FIXTURES.guardian.figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).card,
  stats: {
    mrs: 40,
    reviews: 100,
    contrib: 200,
    days: 30,
    projects: 3,
    people: 5,
    comments: 60,
    approvals: 12,
    issues: 4,
  },
};

describe('bento', () => {
  it('sizes the heaviest number large and the next medium, the months after them', () => {
    const tiles = bento({
      card: {
        ...card,
        stats: {
          mrs: 40,
          reviews: 100,
          contrib: 200,
          days: 30,
          projects: 3,
          people: 5,
          comments: 60,
          approvals: 12,
          issues: 4,
        },
      },
      duo: 0,
      got: 2,
      collectibles: 8,
    });

    expect(tiles.slice(0, 3).map(({ label, size }) => [label, size])).toEqual([
      ['reviews given', 'l'],
      ['contributions', 'm'],
      [expect.stringMatching(/month/), undefined],
    ]);
    expect(tiles).toHaveLength(11);
  });

  it('makes the nine numbers the card can carry pickable, and the rest records', () => {
    const tiles = bento({ card, duo: 4, got: 3, collectibles: 8 });

    expect(new Set(tiles.flatMap(({ key }) => (key ? [key] : [])))).toEqual(
      new Set(['mrs', 'reviews', 'contrib', 'days', 'projects', 'people', 'comments', 'approvals', 'issues']),
    );
    expect(tiles.find(({ label }) => label === 'artifacts')?.value).toBe('3/8');
    expect(tiles.find(({ label }) => label === 'through Duo')?.value).toBe(4);
  });

  it('counts no collectibles where nothing was played', () => {
    const tiles = bento({ card, duo: 4, collectibles: 8 });

    expect(tiles.map(({ label }) => label)).not.toContain('artifacts');
    expect(tiles).toHaveLength(11);
  });

  it('makes the contributor level a tenth pickable number', () => {
    const tiles = bento({
      card: { ...card, stats: { ...card.stats, contributorLevel: 3 } },
      duo: 4,
      got: 3,
      collectibles: 8,
    });

    expect(tiles.filter(({ key }) => key).map(({ key }) => key)).toHaveLength(10);
    expect(tiles.find(({ key }) => key === 'contributorLevel')).toMatchObject({ label: 'contributor level', value: 3 });
  });

  it.each([
    ['with the collectibles', { got: 3 }, {}],
    ['without the collectibles', {}, {}],
    ['with the collectibles and a contributor level', { got: 3 }, { contributorLevel: 3 }],
    ['with a contributor level in the collectibles’ place', {}, { contributorLevel: 3 }],
  ])('fills every row of the five-column grid %s, stretching only the last tile', (_, played, more) => {
    const tiles = bento({ card: { ...card, stats: { ...card.stats, ...more } }, duo: 4, collectibles: 8, ...played });
    const SPANS: Record<string, number> = { l: 4, m: 2, fill: 2, wide: 3, broad: 4, full: 5 };
    const span = ({ size, months }: (typeof tiles)[number]) => (months ? 3 : (SPANS[size ?? ''] ?? 1));

    expect(tiles.reduce((cells, tile) => cells + span(tile), 0) % 5).toBe(0);
    expect(tiles.slice(2, -1).every(({ size }) => size === undefined)).toBe(true);
  });

  it('says people you worked with on a collaboration card, and charts its contributions by month', () => {
    const tiles = bento({
      card: {
        ...card,
        readOn: 'collaboration',
        monthly: { of: 'contributions', counts: [0, 0, 0, 0, 0, 3, 1, 0, 0, 0, 0, 0] },
      },
      duo: 0,
      collectibles: 8,
    });

    expect(tiles.find(({ key }) => key === 'people')?.label).toBe('people you worked with');
    expect(tiles.find(({ months }) => months)?.label).toBe('contributions by month · peak June');
    expect(tiles.map(({ label }) => label)).toEqual(
      expect.arrayContaining(['comments', 'approvals given', 'issues opened']),
    );
  });

  it('ranks the top contributor level large in a year of few other numbers', () => {
    const tiles = bento({
      card: {
        ...card,
        stats: {
          mrs: 0,
          reviews: 0,
          contrib: 0,
          days: 0,
          projects: 0,
          people: 0,
          comments: 0,
          approvals: 0,
          issues: 0,
          contributorLevel: 5,
        },
      },
      duo: 0,
      collectibles: 8,
    });

    expect(tiles[0]).toMatchObject({ key: 'contributorLevel', size: 'l' });
  });

  it('ranks a contributor level medium behind a busier number, by its share of the top contributor level', () => {
    const tiles = bento({
      card: {
        ...card,
        stats: {
          mrs: 100,
          reviews: 10,
          contrib: 40,
          days: 20,
          projects: 2,
          people: 3,
          comments: 0,
          approvals: 0,
          issues: 0,
          contributorLevel: 4,
        },
      },
      duo: 0,
      collectibles: 8,
    });

    expect(tiles.slice(0, 2).map(({ key, size }) => [key, size])).toEqual([
      ['mrs', 'l'],
      ['contributorLevel', 'm'],
    ]);
  });

  it('charts a code year’s merges by month and marks its peak month', () => {
    const { card } = runPlan(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    });
    const tiles = bento({ card, duo: 0, got: 0, collectibles: 8 });

    expect(tiles.find(({ months }) => months)?.label).toMatch(/^merges by month · peak [A-Z][a-z]+$/);
  });

  it('charts a code year with nothing merged by its contributions each month', () => {
    const { card } = runPlan(EDGE_CASES.nothingMerged, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR });
    const tiles = bento({ card, duo: 0, got: 0, collectibles: 8 });

    expect(tiles.find(({ months }) => months)).toMatchObject({
      label: 'contributions by month · peak March',
      months: { peak: 2 },
    });
  });

  it('draws no months for a year with nothing in any month, and still fills every row', () => {
    const figures = { ...EDGE_CASES.nothingMerged, monthlyContributions: Array<number>(12).fill(0) };
    const { card } = runPlan(figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR });
    const tiles = bento({ card, duo: 0, got: 0, collectibles: 8 });
    const SPANS: Record<string, number> = { l: 4, m: 2, fill: 2, wide: 3, broad: 4, full: 5 };

    expect(tiles.filter(({ months }) => months)).toEqual([]);
    expect(tiles.reduce((cells, { size }) => cells + (SPANS[size ?? ''] ?? 1), 0) % 5).toBe(0);
  });

  it.each([
    ['a product manager', ROUTE_CASES.productManager],
    ['a designer', COLLABORATION_CASES.designer],
    ['a Guardian on the code route', FIXTURES.guardian],
  ])('shows %s no tile with a zero', (_, { subject, figures }: StoryFixture) => {
    const { card } = runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR });
    const tiles = bento({ card, duo: figures.duoReviewedMRs, got: 0, collectibles: 8 });

    expect(tiles.filter(({ value }) => value === 0 || String(value).startsWith('0/'))).toEqual([]);
  });

  it('keeps the projects of a year that worked with no one, and lets the card pick them', () => {
    const tiles = bento({ card: { ...card, stats: { ...card.stats, people: 0 } }, duo: 4, got: 3, collectibles: 8 });

    expect(tiles.find(({ label }) => label === 'projects')).toMatchObject({ value: 3, key: 'projects' });
  });
});
