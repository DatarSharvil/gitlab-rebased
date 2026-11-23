import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { publishedCorpus } from '~/cli/published_data_double';
import { dashboardData } from '../projections/dashboardSources';
import { ACHIEVEMENT_YEAR, AWARDS, ON_GITLAB_COM, SELF_MANAGED } from './achievementFixtures';
import { achievementFigures } from './achievements';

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
