import { describe, expect, it } from 'vitest';
import { publishedCorpus } from '~/cli/published_data_double';
import type { PublishedData } from '~/cli/published_files';
import { dashboardData } from '../projections/dashboardSources';
import { ACHIEVEMENT_YEAR, AWARDS, ON_GITLAB_COM, SELF_MANAGED } from './achievementFixtures';
import { achievementCounts, achievementFigures, RARITIES } from './achievements';

const imageOf = (name: string) => AWARDS.contributor.publicAwards.find((award) => award.name === name)?.avatarUrl;

const reportWith = (awards: PublishedData['awards']): PublishedData => ({ ...publishedCorpus, awards });

const figuresOf = (awards: PublishedData['awards'], instanceUrl = ON_GITLAB_COM) => {
  const { achievements } = dashboardData(reportWith(awards));
  if (!achievements) throw new Error('the report has its achievements');
  return achievementFigures(achievements, ACHIEVEMENT_YEAR, instanceUrl);
};

describe('the achievements of the year', () => {
  it('lists each public one once, latest first, with its image, name, description, last date, awarding group and count', () => {
    expect(figuresOf(AWARDS.contributor).achievements).toEqual([
      {
        name: 'Fast review!',
        description: 'Reviewed a merge request within an hour of being asked',
        avatarUrl: imageOf('Fast review!'),
        awardedAt: '2026-10-21T08:45:00Z',
        groupFullPath: 'acme/recognition',
        count: 3,
      },
      {
        name: 'Notable Contributor',
        description: 'Named the notable contributor of a GitLab release',
        avatarUrl: imageOf('Notable Contributor'),
        awardedAt: '2026-08-20T16:00:00Z',
        groupFullPath: 'gitlab-org/achievements',
        count: 2,
      },
      {
        name: 'Hackathon Second Place',
        description: 'Placed second in a GitLab Hackathon',
        avatarUrl: imageOf('Hackathon Second Place'),
        awardedAt: '2026-05-28T12:00:00Z',
        groupFullPath: 'gitlab-org/achievements',
        count: 1,
      },
    ]);
  });
});

describe('the awards of the year from groups that aren’t public', () => {
  it('are counted in the year’s total and as a number of their own', () => {
    expect(figuresOf(AWARDS.contributor)).toMatchObject({ total: 8, privateCount: 2 });
  });

  it('name no achievement where they are the only ones', () => {
    expect(figuresOf(AWARDS.onlyPrivate)).toMatchObject({ total: 2, privateCount: 2, achievements: [] });
  });
});

describe('the contributor level held on the year’s last day', () => {
  it.each([
    ['awarded the year before', AWARDS.contributor, { level: 3, awardedAt: '2025-11-04T10:00:00Z' }],
    ['reached during the year', AWARDS.levelledUp, { level: 3, awardedAt: '2026-06-30T10:00:00Z' }],
    [
      'held before one awarded after the year',
      AWARDS.levelledUpAfterTheYear,
      { level: 3, awardedAt: '2025-04-11T10:00:00Z' },
    ],
    [
      'a lower one was awarded after it',
      AWARDS.lowerContributorLevelAfterAHigher,
      { level: 4, awardedAt: '2026-03-12T10:00:00Z' },
    ],
  ])('shows on gitlab.com with its date, where %s', (_case, awards, held) => {
    expect(figuresOf(awards).contributorLevel).toEqual(held);
  });

  it.each([
    ['on a self-managed instance, whatever the awarding group', AWARDS.contributor, SELF_MANAGED],
    ['where a group other than gitlab-org/achievements awarded it', AWARDS.lookalikeContributorLevel, ON_GITLAB_COM],
    ['where none was awarded', AWARDS.none, ON_GITLAB_COM],
  ])('is none %s', (_case, awards, instanceUrl) => {
    expect(figuresOf(awards, instanceUrl).contributorLevel).toBeUndefined();
  });
});

describe('achievementCounts', () => {
  const JOURNEY = 'gitlab-org/achievements';
  const award = (name: string, createdAt: string, groupFullPath = 'pajamas/awards') => ({
    name,
    createdAt,
    groupFullPath,
  });
  const unranked = { rarity: null, contributorLevel: false };

  it('counts each achievement once with its awards, the latest awarded first', () => {
    expect(
      achievementCounts(
        [
          award('Fast review!', '2026-03-01T09:00:00Z'),
          award('Docs hero', '2026-08-01T09:00:00Z'),
          award('Fast review!', '2026-05-01T09:00:00Z'),
        ],
        ON_GITLAB_COM,
      ),
    ).toEqual([
      { name: 'Docs hero', count: 1, ...unranked },
      { name: 'Fast review!', count: 2, ...unranked },
    ]);
  });

  it('keeps apart two achievements of one name from different groups', () => {
    expect(
      achievementCounts(
        [award('Helper', '2026-03-01T09:00:00Z', 'group-a'), award('Helper', '2026-04-01T09:00:00Z', 'group-b')],
        ON_GITLAB_COM,
      ),
    ).toEqual([
      { name: 'Helper', count: 1, ...unranked },
      { name: 'Helper', count: 1, ...unranked },
    ]);
  });

  it.each([
    ['Level 1 Contributor', 'common', true],
    ['Level 2 Contributor', 'uncommon', true],
    ['Level 3 Contributor', 'rare', true],
    ['Level 4 Contributor', 'epic', true],
    ['Level 5 Contributor', 'legendary', true],
    ['Hackathon Third Place', 'epic', false],
    ['Hackathon Second Place', 'epic', false],
    ['Hackathon First Place', 'legendary', false],
    ['Notable Contributor', 'legendary', false],
  ])('ranks %s of the contributor journey as %s, however often it was awarded', (name, rarity, contributorLevel) => {
    const [counted] = achievementCounts(
      [award(name, '2026-03-01T09:00:00Z', JOURNEY), award(name, '2026-04-01T09:00:00Z', JOURNEY)],
      ON_GITLAB_COM,
    );

    expect({ rarity: RARITIES[counted?.rarity ?? -1], contributorLevel: counted?.contributorLevel }).toEqual({
      rarity,
      contributorLevel,
    });
  });

  it.each([
    ['an achievement outside the journey, however often it was awarded', 'Fast review!', JOURNEY, ON_GITLAB_COM],
    ['a journey name awarded by another group', 'Notable Contributor', 'pajamas/awards', ON_GITLAB_COM],
    ['the journey on a self-managed instance', 'Notable Contributor', JOURNEY, SELF_MANAGED],
  ])('gives no rarity to %s', (_case, name, group, instanceUrl) => {
    const awards = Array.from({ length: 30 }, () => award(name, '2026-03-01T09:00:00Z', group));

    expect(achievementCounts(awards, instanceUrl)).toEqual([{ name, count: 30, ...unranked }]);
  });
});
