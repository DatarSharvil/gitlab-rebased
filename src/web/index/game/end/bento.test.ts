import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { bento } from './bento';
import { endCard } from './endCard';

const card = { ...endCard(FIXTURES.guardian.figures, 'reader', FIXTURE_YEAR) };

describe('bento', () => {
  it('sizes the heaviest number large and the next medium, the months after them', () => {
    const tiles = bento({
      card: {
        ...card,
        stats: { mrs: 40, reviews: 100, contrib: 200, days: 30, projects: 3, people: 5 },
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
    expect(tiles).toHaveLength(9);
  });

  it('makes the six numbers the card can carry pickable, and the rest records', () => {
    const tiles = bento({ card, duo: 4, got: 3, collectibles: 8 });

    expect(tiles.filter(({ key }) => key).map(({ key }) => key)).toHaveLength(6);
    expect(tiles.find(({ label }) => label === 'artifacts')?.value).toBe('3/8');
    expect(tiles.find(({ label }) => label === 'through Duo')?.value).toBe(4);
  });

  it('counts no collectibles where nothing was played, the last tile filling the gap their tile leaves', () => {
    const tiles = bento({ card, duo: 4, collectibles: 8 });

    expect(tiles.map(({ label }) => label)).not.toContain('artifacts');
    expect(tiles).toHaveLength(8);
    expect(tiles.at(-1)?.size).toBe('fill');
    expect(tiles.slice(0, -1).map(({ size }) => size)).not.toContain('fill');
  });

  it('makes the contributor level a seventh pickable number, the last tile taking a row of its own', () => {
    const tiles = bento({
      card: { ...card, stats: { ...card.stats, contributorLevel: 3 } },
      duo: 4,
      got: 3,
      collectibles: 8,
    });

    expect(tiles.filter(({ key }) => key).map(({ key }) => key)).toHaveLength(7);
    expect(tiles.find(({ key }) => key === 'contributorLevel')).toMatchObject({ label: 'contributor level', value: 3 });
    expect(tiles).toHaveLength(10);
    expect(tiles.at(-1)?.size).toBe('full');
    expect(tiles.map(({ size }) => size)).not.toContain('fill');
  });

  it('fills the grid without stretching a tile where the contributor level takes the collectibles’ place', () => {
    const tiles = bento({ card: { ...card, stats: { ...card.stats, contributorLevel: 3 } }, duo: 4, collectibles: 8 });

    expect(tiles).toHaveLength(9);
    expect(tiles.map(({ size }) => size)).not.toContain('fill');
    expect(tiles.map(({ size }) => size)).not.toContain('full');
  });

  it('ranks the top contributor level large in a year of few other numbers', () => {
    const tiles = bento({
      card: {
        ...card,
        stats: { mrs: 0, reviews: 0, contrib: 0, days: 0, projects: 0, people: 0, contributorLevel: 5 },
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
        stats: { mrs: 100, reviews: 10, contrib: 40, days: 20, projects: 2, people: 3, contributorLevel: 4 },
      },
      duo: 0,
      collectibles: 8,
    });

    expect(tiles.slice(0, 2).map(({ key, size }) => [key, size])).toEqual([
      ['mrs', 'l'],
      ['contributorLevel', 'm'],
    ]);
  });

  it('marks the peak month, and none in a year with nothing merged', () => {
    const peaked = bento({
      card: { ...card, monthly: [1, 9, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      duo: 0,
      got: 0,
      collectibles: 8,
    });
    const empty = bento({ card: { ...card, monthly: Array(12).fill(0) }, duo: 0, got: 0, collectibles: 8 });

    expect(peaked.find(({ months }) => months)).toMatchObject({ label: 'peak month · February', months: { peak: 1 } });
    expect(empty.find(({ months }) => months)?.months?.peak).toBe(-1);
  });
});
