import { describe, expect, it } from 'vitest';
import { AWARDS, ON_GITLAB_COM, SELF_MANAGED } from '../../../figures/achievementFixtures';
import type { Archetype } from '../../archetype';
import { COLLABORATION_CASES, EDGE_CASES, FIXTURE_YEAR, FIXTURES, withAwards } from '../../figureFixtures';
import { runPlan } from '../../runPlan';
import { type EndCardSources, endCard, sampleCard, serialOf, togglePick } from './endCard';

const GUARDIAN: Archetype = { key: 'guardian', title: 'The Guardian', readOn: 'code' };

const year = (overrides: Partial<EndCardSources> = {}): EndCardSources => ({
  totalReviewedMRs: 4,
  monthlyMerges: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  totalMergedMRs: 10,
  uniqueCollaborators: 3,
  contributions: 40,
  activeDays: 22,
  projectMerges: [{ name: 'a', merged: 10, path: 'group/a' }],
  longestStreak: null,
  firstMergedOn: '2026-01-16',
  duoReviewedMRs: 0,
  contributorJourneyTag: null,
  contributorLevelAwarded: null,
  contributionsBy: {},
  monthlyContributions: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 0, 0],
  projectContributions: [{ name: 'a', contributions: 40, path: 'group/a' }],
  ...overrides,
});

describe('endCard', () => {
  it('numbers the card from the handle, as the kit does', () => {
    expect(serialOf('@username')).toBe(serialOf('@username'));
    expect(serialOf('@username')).toMatch(/^\d{4}$/);
    expect(serialOf('@username')).not.toBe(serialOf('@someone'));
  });

  it('dates the card from the first merge and counts the active days', () => {
    expect(endCard(year(), GUARDIAN, 'reader', '2026', 'code').since).toBe('since Jan 16 · 22 active days');
    expect(endCard(year({ firstMergedOn: null }), GUARDIAN, 'reader', '2026', 'code').since).toBe('22 active days');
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
    expect(endCard(year(overrides as Partial<EndCardSources>), GUARDIAN, 'reader', '2026', 'code').tag).toBe(tag);
  });

  it.each([
    ['a streak of two weeks', { longestStreak: { days: 14, from: '2026-03-01', to: '2026-03-14' } }, 'Streak keeper'],
    [
      'a month holding over a third of the contributions',
      { monthlyContributions: [0, 0, 16, 4, 4, 4, 4, 4, 4, 0, 0, 0] },
      'Mar surge',
    ],
    [
      'six projects contributed to',
      {
        projectContributions: ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => ({
          name,
          contributions: 1,
          path: `group/${name}`,
        })),
      },
      'Wide ranger',
    ],
    [
      'half again as many approvals as issues and merge requests opened',
      { contributionsBy: { approved: 15, issueOpened: 8, mergeRequestOpened: 2 } },
      'Trusted approver',
    ],
    ['none of these', { contributionsBy: { approved: 3, issueOpened: 8 } }, 'Steady hand'],
  ])('tags a collaboration year of %s', (_, overrides, tag) => {
    expect(endCard(year(overrides as Partial<EndCardSources>), GUARDIAN, 'reader', '2026', 'collaboration').tag).toBe(
      tag,
    );
  });

  it('tags a collaboration year by its contributions, not by the merges it has none of', () => {
    const merged = { monthlyMerges: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], totalReviewedMRs: 40 };
    expect(endCard(year(merged), GUARDIAN, 'reader', '2026', 'collaboration').tag).toBe('Steady hand');
  });

  it('calls a reviewer with no merge and no streak on the collaboration route no quiet hand', () => {
    const { subject, figures } = COLLABORATION_CASES.approver;
    const unbroken = { ...figures, longestStreak: null };
    expect(runPlan(unbroken, { reader: subject, gitlabYear: FIXTURE_YEAR }, 'collaboration').card.tag).toBe(
      'Wide ranger',
    );
  });

  it('counts a collaboration year’s projects by its contributions, the projects Wide ranger is earned on', () => {
    const sixContributed = year({
      projectMerges: [],
      projectContributions: ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => ({ name, contributions: 1, path: name })),
    });
    const collaboration = endCard(sixContributed, GUARDIAN, 'reader', '2026', 'collaboration');
    const code = endCard(sixContributed, GUARDIAN, 'reader', '2026', 'code');

    expect({ tag: collaboration.tag, projects: collaboration.stats.projects }).toEqual({
      tag: 'Wide ranger',
      projects: 6,
    });
    expect(code.stats.projects).toBe(0);
  });

  it('calls a year with no review no quiet hand', () => {
    expect(endCard(year({ totalReviewedMRs: 0, totalMergedMRs: 0 }), GUARDIAN, 'reader', '2026', 'code').tag).not.toBe(
      'Quiet hand',
    );
  });

  it('counts no active days where there were none', () => {
    expect(endCard(year({ firstMergedOn: null, activeDays: 0 }), GUARDIAN, 'reader', '2026', 'code').since).not.toMatch(
      /\b0\b/,
    );
  });

  it('calls a year with nothing merged no surge', () => {
    expect(endCard(EDGE_CASES.nothingMerged, GUARDIAN, 'reader', FIXTURE_YEAR, 'code').tag).not.toMatch(/surge/);
  });

  it('names the archetype it is handed by its role, in its look', () => {
    const card = endCard(year(), { key: 'mentor', title: 'The Mentor', readOn: 'code' }, 'reader', '2026', 'code');

    expect([card.archetype, card.role, card.look.key]).toEqual(['mentor', 'Mentor', 'mentor']);
  });

  it('shows another archetype on the sample record, never the reader’s', () => {
    const card = endCard(year(), GUARDIAN, 'reader', '2026', 'code');
    const sample = sampleCard(card, 'engine');

    expect(sample).toMatchObject({ handle: '@username', role: 'Engine', serial: '0424', sample: true });
    expect(sample.stats.mrs).toBe(71);
    expect(sampleCard(card, card.archetype ?? 'guardian')).toBe(card);
  });

  it.each([
    ['a Notable Contributor of the year, before a hackathon place', AWARDS.contributor, 'Notable Contributor'],
    ['the highest hackathon place of the year', AWARDS.hackathons, 'Hackathon 1st place'],
  ])('tags %s before every other tag', (_, awards, tag) => {
    expect(
      endCard(withAwards(FIXTURES.guardian, awards, ON_GITLAB_COM).figures, GUARDIAN, 'reader', FIXTURE_YEAR, 'code')
        .tag,
    ).toBe(tag);
  });

  it.each([
    ['a contributor journey awarded in another year', AWARDS.journeyLastYear, ON_GITLAB_COM],
    ['a contributor journey on a self-managed instance', AWARDS.contributor, SELF_MANAGED],
  ])('keeps the tag the year earns for %s', (_, awards, instanceUrl) => {
    expect(
      endCard(withAwards(FIXTURES.guardian, awards, instanceUrl).figures, GUARDIAN, 'reader', FIXTURE_YEAR, 'code').tag,
    ).toBe('Streak keeper');
  });

  it.each([
    ['the one awarded this year', AWARDS.levelledUp, 3],
    ['the highest awarded this year, where a lower came after it', AWARDS.lowerContributorLevelAfterAHigher, 4],
  ])('offers %s as the contributor level to pick', (_, awards, level) => {
    const card = endCard(
      withAwards(FIXTURES.guardian, awards, ON_GITLAB_COM).figures,
      GUARDIAN,
      'reader',
      FIXTURE_YEAR,
      'code',
    );

    expect(card.stats.contributorLevel).toBe(level);
  });

  it.each([
    ['held since an earlier year', AWARDS.contributor, ON_GITLAB_COM],
    ['awarded by a group that is not GitLab’s', AWARDS.lookalikeContributorLevel, ON_GITLAB_COM],
    ['awarded on a self-managed instance', AWARDS.levelledUp, SELF_MANAGED],
    ['never awarded', AWARDS.none, ON_GITLAB_COM],
  ])('offers no contributor level %s', (_, awards, instanceUrl) => {
    const card = endCard(
      withAwards(FIXTURES.guardian, awards, instanceUrl).figures,
      GUARDIAN,
      'reader',
      FIXTURE_YEAR,
      'code',
    );

    expect(card.stats).not.toHaveProperty('contributorLevel');
  });

  it('keeps three numbers on the card, the newest pick pushing out the oldest, and never none', () => {
    expect(togglePick(['mrs', 'reviews', 'people'], 'days')).toEqual(['reviews', 'people', 'days']);
    expect(togglePick(['mrs', 'reviews'], 'mrs')).toEqual(['reviews']);
    expect(togglePick(['mrs'], 'mrs')).toEqual(['mrs']);
  });
});
