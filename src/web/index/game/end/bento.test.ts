import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../../figureFixtures';
import { bento } from './bento';
import { endCard } from './endCard';

const card = { ...endCard(FIXTURES.guardian.figures, 'reader', FIXTURE_YEAR) };

describe('bento', () => {
  it('sizes the heaviest number large and the next medium, the months after them', () => {
    const tiles = bento({
      card: { ...card, stats: { mrs: 40, reviews: 100, contrib: 200, days: 30, projects: 3, people: 5 } },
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
