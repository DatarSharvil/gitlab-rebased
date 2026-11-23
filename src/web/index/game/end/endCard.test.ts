import { describe, expect, it } from 'vitest';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES, linesWithheld } from '../../figureFixtures';
import { cardLine, type EndCardSources, endCard, sampleCard, serialOf, togglePick } from './endCard';

const year = (overrides: Partial<EndCardSources> = {}): EndCardSources => ({
  totalAuthoredMRs: 10,
  totalReviewedMRs: 4,
  totalLinesAdded: 300,
  totalLinesDeleted: 200,
  shrinkingMRs: 3,
  monthlyMerges: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  totalMergedMRs: 10,
  uniqueCollaborators: 3,
  contributions: 40,
  activeDays: 22,
  projectMerges: [{ name: 'a', merged: 10 }],
  longestStreak: null,
  firstMergedOn: '2026-01-16',
  duoReviewedMRs: 0,
  ...overrides,
});

describe('endCard', () => {
  it('numbers the card from the handle, as the kit does', () => {
    expect(serialOf('@username')).toBe(serialOf('@username'));
    expect(serialOf('@username')).toMatch(/^\d{4}$/);
    expect(serialOf('@username')).not.toBe(serialOf('@someone'));
  });

  it('dates the card from the first merge and counts the active days', () => {
    expect(endCard(year(), 'reader', '2026').since).toBe('since Jan 16 · 22 active days');
    expect(endCard(year({ firstMergedOn: null }), 'reader', '2026').since).toBe('22 active days');
  });

  it.each([
    ['a streak of two weeks', { longestStreak: { days: 14, from: '2026-03-01', to: '2026-03-14' } }, 'Streak keeper'],
    [
      'a month holding over a third of the merges',
      { monthlyMerges: [0, 0, 4, 1, 1, 1, 1, 1, 1, 0, 0, 0] },
      'Mar surge',
    ],
    [
      'six projects',
      { projectMerges: ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => ({ name, merged: 1 })) },
      'Wide ranger',
    ],
    ['half again as many reviews as merges', { totalReviewedMRs: 15 }, 'Quiet hand'],
    ['none of these', {}, 'Long-haul finisher'],
  ])('tags %s', (_, overrides, tag) => {
    expect(endCard(year(overrides as Partial<EndCardSources>), 'reader', '2026').tag).toBe(tag);
  });

  it('calls a year with nothing merged no surge', () => {
    expect(endCard(EDGE_CASES.nothingMerged, 'reader', FIXTURE_YEAR).tag).not.toMatch(/surge/);
  });

  it('names the archetype by its role, and names none where the year reads as no archetype', () => {
    const guardian = endCard(FIXTURES.guardian.figures, 'reader', FIXTURE_YEAR);
    const withheld = endCard(linesWithheld(FIXTURES.guardian).figures, 'reader', FIXTURE_YEAR);

    expect([guardian.archetype, guardian.role]).toEqual(['guardian', 'Guardian']);
    expect([withheld.archetype, withheld.role, withheld.look.key]).toEqual([null, null, 'refactorer']);
    expect(cardLine(withheld, ['mrs'])).not.toMatch(/The /);
  });

  it('shows another archetype on the sample record, never the reader’s', () => {
    const card = endCard(year(), 'reader', '2026');
    const sample = sampleCard(card, 'engine');

    expect(sample).toMatchObject({ handle: '@username', role: 'Engine', serial: '0424', sample: true });
    expect(sample.stats.mrs).toBe(71);
    expect(sampleCard(card, card.archetype ?? 'guardian')).toBe(card);
  });

  it('writes the line a share carries from the picked numbers', () => {
    const card = endCard(year(), 'reader', '2026');

    expect(cardLine(card, ['mrs', 'people'])).toBe(
      `Rebased 2026 · @reader · The ${card.role} · 10 merge requests · 3 people you built with`,
    );
  });

  it('keeps three numbers on the card, the newest pick pushing out the oldest, and never none', () => {
    expect(togglePick(['mrs', 'reviews', 'people'], 'days')).toEqual(['reviews', 'people', 'days']);
    expect(togglePick(['mrs', 'reviews'], 'mrs')).toEqual(['reviews']);
    expect(togglePick(['mrs'], 'mrs')).toEqual(['mrs']);
  });
});
