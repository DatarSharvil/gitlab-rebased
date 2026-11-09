import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURES, linesWithheld } from '../../index/figureFixtures';
import { readerCard } from './readerCard';

describe('the reader’s card on the dashboard', () => {
  const guardian = readerCard(FIXTURES.guardian.figures, 'priya.raman');
  const cells = (card: ReturnType<typeof readerCard>) => card.stats.map(({ value, label }) => [value, label]);

  it('carries the handle and the archetype whose emblem it draws, and no team or role', () => {
    expect(guardian).toMatchObject({ handle: '@priya.raman', archetype: 'guardian', title: 'The Guardian' });
  });

  it('fills a grid of what was merged and reviewed, the peak month, the top project, net lines and the streak', () => {
    expect(cells(guardian)).toEqual([
      ['34', 'merged'],
      ['103', 'reviewed'],
      ['8', 'in March'],
      ['18', 'in top project'],
      ['+871', 'net lines'],
      ['14', 'day streak'],
    ]);
  });

  it('leaves the net lines’ cell out when the run withheld the lines, and the archetype with them', () => {
    const card = readerCard(linesWithheld(FIXTURES.guardian).figures, 'priya.raman');
    expect(cells(card).map(([, label]) => label)).toEqual([
      'merged',
      'reviewed',
      'in March',
      'in top project',
      'day streak',
    ]);
    expect(card.archetype).toBeNull();
    expect(card.title).toBeUndefined();
  });

  it('leaves out a peak, a top project and a streak the year never had, keeping its zeros', () => {
    expect(cells(readerCard({ ...EDGE_CASES.nothingMerged, longestStreak: null }, 'x'))).toEqual([
      ['0', 'merged'],
      ['103', 'reviewed'],
      ['+871', 'net lines'],
    ]);
  });

  it('signs lines removed on the whole', () => {
    expect(cells(readerCard(FIXTURES.refactorer.figures, 'x'))).toContainEqual([
      expect.stringMatching(/^-[\d,]+$/),
      'net lines',
    ]);
  });

  it('says the whole card to a screen reader', () => {
    expect(guardian.label).toBe(
      '@priya.raman, The Guardian. 34 merged, 103 reviewed, 8 in March, 18 in top project, +871 net lines, 14 day streak',
    );
  });
});
