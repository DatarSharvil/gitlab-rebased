import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import type { PublishedData } from '~/cli/published_files';
import { AWARDS } from '../figures/achievementFixtures';
import { dashboardData } from '../projections/dashboardSources';
import { dashboardLayout } from './dashboardLayout';

describe('the dashboard of a year', () => {
  const year = String(YEAR);
  const layoutOf = (report: PublishedData) => dashboardLayout(dashboardData(report), year);
  const nothingMerged: PublishedData = {
    ...corpus,
    authored_merge_requests: { publicMergeRequests: [], privateMergeRequests: [] },
  };
  const nothingPublic = (awards: PublishedData['awards']): PublishedData => ({
    ...nothingMerged,
    user_info: { ...corpus.user_info, joinedAt: '2024-11-04T09:00:00Z' },
    assigned_merge_requests: { publicMergeRequests: [], privateMergeRequests: [] },
    reviewed_merge_requests: { publicMergeRequests: [], privateMergeRequests: [] },
    issues: { publicIssues: [], privateIssues: [] },
    epics: { publicEpics: [], privateEpics: [] },
    contributions: { publicContributions: [], privateContributions: [] },
    awards,
  });

  it('opens a year of code on activity, then merge requests, issues and epics, code and people', () => {
    expect(layoutOf(corpus)).toEqual({
      sections: ['activity', 'mergeRequests', 'issues', 'code', 'people'],
      yourYear: null,
    });
  });

  it('opens a year with nothing merged on the same sections as a year of code', () => {
    expect(layoutOf(nothingMerged)).toEqual(layoutOf(corpus));
  });

  it('gives a year with nothing public its own panel and no section of cards', () => {
    expect(layoutOf(nothingPublic(undefined)).sections).toEqual(['yourYear']);
  });

  it('fills the panel of a year with nothing public with the day the reader joined and the year’s facts', () => {
    expect(layoutOf(nothingPublic(undefined)).yourYear).toEqual({
      joinedOn: 'Nov 4, 2024',
      ordinal: 'third',
      facts: [
        { label: 'joined', value: 'Nov 2024', said: 'joined Nov 2024' },
        { label: 'on gitlab', value: 'Year three', said: 'year three on GitLab' },
        { label: 'this year’s work', value: 'Private', said: 'this year’s work in private projects' },
      ],
      award: null,
    });
  });

  it('names the award of a year with nothing public, as its facts do, with its group and date', () => {
    const { yourYear } = layoutOf(nothingPublic(AWARDS.contributor));

    expect(yourYear?.facts[2]).toMatchObject({ label: 'awarded', value: 'Fast review!' });
    expect(yourYear?.award).toMatchObject({
      name: 'Fast review!',
      groupFullPath: 'acme/recognition',
      awardedAt: '2026-10-21T08:45:00Z',
    });
  });
});
