import { describe, expect, it } from 'vitest';
import { AWARDS, ON_GITLAB_COM, SELF_MANAGED } from '../../../figures/achievementFixtures';
import { FIXTURES, withAwards } from '../../figureFixtures';
import { nextContributorLevel } from './nextContributorLevel';

const nextContributorLevelOf = (awards: (typeof AWARDS)[keyof typeof AWARDS], instanceUrl = ON_GITLAB_COM) =>
  nextContributorLevel(withAwards(FIXTURES.guardian, awards, instanceUrl).figures);

describe('the next contributor level', () => {
  it.each([
    ['held since an earlier year', AWARDS.contributor, 'Unlock Level 4 contributor'],
    ['awarded this year', AWARDS.levelledUp, 'Unlock Level 4 contributor'],
    ['held at the end of the year, before the next came', AWARDS.levelledUpAfterTheYear, 'Unlock Level 4 contributor'],
    ['held, not a lower one awarded after it', AWARDS.lowerContributorLevelAfterAHigher, 'Unlock Level 5 contributor'],
    ['at Level 5', AWARDS.topContributorLevel, 'Top contributor level reached.'],
  ])('names the one after the contributor level %s, linking to the contributor platform', (_, awards, text) => {
    expect(nextContributorLevelOf(awards)).toEqual({ text, href: 'https://contributors.gitlab.com' });
  });

  it.each([
    ['a self-managed instance', AWARDS.contributor, SELF_MANAGED],
    ['a group that is not GitLab’s', AWARDS.lookalikeContributorLevel, ON_GITLAB_COM],
    ['no contributor level', AWARDS.none, ON_GITLAB_COM],
  ])('is not shown for %s', (_, awards, instanceUrl) => {
    expect(nextContributorLevelOf(awards, instanceUrl)).toBeUndefined();
  });
});
