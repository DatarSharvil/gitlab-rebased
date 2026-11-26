import { describe, expect, it } from 'vitest';
import { archetype } from '../../index/archetype';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES, linesWithheld, ROUTE_CASES } from '../../index/figureFixtures';
import { shownCopy, spoken } from '../../index/phrases';
import { runPlan } from '../../index/runPlan';
import { readerCard, readerCopy } from './readerCard';

describe('the reader’s card on the dashboard', () => {
  const GUARDIAN = archetype(FIXTURES.guardian.figures, 'code');
  const guardian = readerCard(FIXTURES.guardian.figures, GUARDIAN, 'priya.raman');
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

  it('leaves the net lines’ cell out when the run withheld the lines', () => {
    const card = readerCard(linesWithheld(FIXTURES.guardian).figures, GUARDIAN, 'priya.raman');
    expect(cells(card).map(([, label]) => label)).toEqual([
      'merged',
      'reviewed',
      'in March',
      'in top project',
      'day streak',
    ]);
  });

  it('leaves out a merge, a peak, a top project and a streak the year never had', () => {
    expect(cells(readerCard({ ...EDGE_CASES.nothingMerged, longestStreak: null }, GUARDIAN, 'x'))).toEqual([
      ['103', 'reviewed'],
      ['+871', 'net lines'],
    ]);
  });

  it('leaves out a review the year never had', () => {
    const card = readerCard({ ...FIXTURES.guardian.figures, totalReviewedMRs: 0 }, GUARDIAN, 'x');
    expect(cells(card).map(([, label]) => label)).not.toContain('reviewed');
  });

  it('fills no cell at all for a year with nothing public, and says only who it is', () => {
    const { figures, subject } = ROUTE_CASES.private;
    const card = readerCard(figures, archetype(figures, 'collaboration'), subject.username);
    expect(card.stats).toEqual([]);
    expect(card.label).toBe('@noor.haddad, The Artisan');
  });

  it('signs lines removed on the whole', () => {
    expect(cells(readerCard(FIXTURES.refactorer.figures, GUARDIAN, 'x'))).toContainEqual([
      expect.stringMatching(/^-[\d,]+$/),
      'net lines',
    ]);
  });

  it('tells a year with nothing public it is the Artisan, in words that cite no figure', () => {
    const { figures, subject } = ROUTE_CASES.private;
    const copy = readerCopy(figures, runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }));
    const cited = [...copy.headline, ...copy.body.flat()].filter((phrase) => typeof phrase !== 'string');

    expect(spoken(shownCopy(copy).headline)).toBe('You’re The Artisan.');
    expect(shownCopy(copy).body.map(spoken)).toEqual(['An Artisan does careful work, much of it out of sight.']);
    expect(cited).toEqual([{ figure: 'The Artisan', key: true }]);
  });

  it('tells any other year of the figure behind its archetype', () => {
    const { figures, subject } = ROUTE_CASES.designer;
    const copy = readerCopy(figures, runPlan(figures, { reader: subject, gitlabYear: FIXTURE_YEAR }));

    expect(shownCopy(copy).body.map(spoken)[0]).toBe('18% of what you did was design work.');
  });

  it('says the whole card to a screen reader', () => {
    expect(guardian.label).toBe(
      '@priya.raman, The Guardian. 34 merged, 103 reviewed, 8 in March, 18 in top project, +871 net lines, 14 day streak',
    );
  });
});
