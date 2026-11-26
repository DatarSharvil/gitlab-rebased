import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import type { PublishedData } from '~/cli/published_files';
import { ciTotals } from '../dashboard/code/ciStats';
import { languageTally } from '../dashboard/code/languageTally';
import { issueEpicHighlights, issueEpicTrend, itemTotals, topLabels } from '../dashboard/issues/issueEpicStats';
import {
  mergeRequestHighlights,
  mergeRequestTotals,
  mergeRequestTrend,
} from '../dashboard/mergeRequests/mergeRequestStats';
import { type InteractionSources, interactionPaths, interactions } from '../dashboard/people/interactions';
import {
  type CommittedMergeRequest,
  commitCollaborators,
  type MergeRequestRole,
} from '../dashboard/people/mrCollaborators';
import { AWARDS } from '../figures/achievementFixtures';
import { activityDays, monthlyFigures, streakFigures, timeOfDayFigures, weekdayFigures } from '../figures/activity';
import { recomputedDurationsInHours } from '../figures/mergeRequestDurations';
import {
  achievementSources,
  activitySources,
  ciSources,
  diffSources,
  issueEpicStatSources,
  mergeRequestStatSources,
  mergeSpeedSources,
  mrCollaboratorSources,
  socialNetworkSources,
} from './dashboardSources';
import { type BucketPair, itemised, population } from './population';

const reader = corpus.user_info.username;

const paths = (records: { projectFullPath: string }[]) => records.map((record) => record.projectFullPath);

const keepsEveryRecord = (projected: BucketPair<object, object>, family: BucketPair<object, object>) => {
  expect(population(projected)).toHaveLength(population(family).length);
  expect(itemised(projected)).toHaveLength(itemised(family).length);
  expect(itemised(projected).length).toBeLessThan(population(projected).length);
};

const keepsEveryPublicMergeRequest = (sources: {
  publicAssignedMergeRequests: object[];
  publicAuthoredMergeRequests: object[];
  publicReviewedMergeRequests: object[];
}) => {
  for (const [family, projected] of [
    [corpus.assigned_merge_requests, sources.publicAssignedMergeRequests],
    [corpus.authored_merge_requests, sources.publicAuthoredMergeRequests],
    [corpus.reviewed_merge_requests, sources.publicReviewedMergeRequests],
  ] as const) {
    expect(projected).toHaveLength(itemised(family).length);
    expect(projected.length).toBeLessThan(population(family).length);
  }
};

describe('activitySources', () => {
  const whole = {
    authoredMergeRequests: corpus.authored_merge_requests,
    reviewedMergeRequests: corpus.reviewed_merge_requests,
    issues: corpus.issues,
    epics: corpus.epics,
    contributions: corpus.contributions,
  };

  it.each([
    ['the contribution heatmap', () => activityDays],
    ['the time-of-day panel', () => timeOfDayFigures],
    ['the weekday heatmap', () => weekdayFigures],
    ['the monthly momentum chart', () => monthlyFigures],
  ])('leaves every figure %s reads unchanged', (_island, figures) => {
    expect(figures()(activitySources(corpus), YEAR)).toEqual(figures()(whole, YEAR));
  });

  it('leaves every figure the productivity streak reads unchanged', () => {
    const asOf = new Date(`${YEAR}-12-31T00:00:00Z`);

    expect(streakFigures(activitySources(corpus), YEAR, asOf)).toEqual(streakFigures(whole, YEAR, asOf));
  });
});

describe('mergeRequestStatSources', () => {
  it('keeps every authored and reviewed record, public and private alike', () => {
    const sources = mergeRequestStatSources(corpus);

    keepsEveryRecord(sources.authoredMergeRequests, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMergeRequests, corpus.reviewed_merge_requests);
  });

  it('leaves the figures, every series and every highlight unchanged', () => {
    const projected = mergeRequestStatSources(corpus);
    const [authored, reviewed] = [
      population(projected.authoredMergeRequests),
      population(projected.reviewedMergeRequests),
    ];
    const whole = [population(corpus.authored_merge_requests), population(corpus.reviewed_merge_requests)] as const;

    expect(mergeRequestTotals(authored, reviewed)).toEqual(mergeRequestTotals(...whole));
    expect(mergeRequestHighlights(authored, reviewed, true)).toEqual(mergeRequestHighlights(...whole, true));
    expect(mergeRequestHighlights(authored, reviewed, true)).toHaveLength(6);
    for (const view of ['monthly', 'milestone'] as const) {
      expect(mergeRequestTrend(authored, reviewed, view, 'lines')).toEqual(mergeRequestTrend(...whole, view, 'lines'));
    }
  });
});

describe('mergeSpeedSources', () => {
  it('leaves every duration unchanged, so the gauge reads the same', () => {
    expect(recomputedDurationsInHours(mergeSpeedSources(corpus).authoredMergeRequests)).toEqual(
      recomputedDurationsInHours(corpus.authored_merge_requests),
    );
  });

  it('counts the reviews given rather than handing over the merge requests', () => {
    const sources = mergeSpeedSources(corpus);

    expect(sources.reviewsGiven).toBe(population(corpus.reviewed_merge_requests).length);
    expect(sources).not.toHaveProperty('reviewedMergeRequests');
  });
});

describe('issueEpicStatSources', () => {
  it('keeps every issue and epic, public and private alike', () => {
    const { issues, epics } = issueEpicStatSources(corpus);

    keepsEveryRecord(issues, corpus.issues);
    keepsEveryRecord(epics, corpus.epics);
  });

  it('leaves the figures, labels, series and highlights unchanged, for issues and for epics', () => {
    const { issues, epics } = issueEpicStatSources(corpus);
    for (const [projected, whole] of [
      [population(issues), population(corpus.issues)],
      [population(epics), population(corpus.epics)],
    ] as const) {
      expect(itemTotals(projected)).toEqual(itemTotals(whole));
      expect(topLabels(projected)).toEqual(topLabels(whole));
      expect(issueEpicHighlights(projected, 'issue')).toEqual(issueEpicHighlights(whole, 'issue'));
      for (const view of ['monthly', 'milestone'] as const) {
        expect(issueEpicTrend(projected, view, true)).toEqual(issueEpicTrend(whole, view, true));
      }
    }
    expect(issueEpicHighlights(population(issues), 'issue')).toHaveLength(2);
  });
});

describe('ciSources', () => {
  it('keeps every record of every family, public and private alike', () => {
    const sources = ciSources(corpus);

    keepsEveryRecord(sources.assignedMRs, corpus.assigned_merge_requests);
    keepsEveryRecord(sources.authoredMRs, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMRs, corpus.reviewed_merge_requests);
  });

  it('leaves every figure unchanged, over the itemised bucket and over the whole population', () => {
    const sources = ciSources(corpus);

    expect(ciTotals(population(sources.authoredMRs))).toEqual(ciTotals(population(corpus.authored_merge_requests)));
    expect(ciTotals(itemised(sources.reviewedMRs))).toEqual(ciTotals(itemised(corpus.reviewed_merge_requests)));
  });

  it('leaves every project path in place for the project filter', () => {
    const sources = ciSources(corpus);

    expect(paths(itemised(sources.assignedMRs))).toEqual(paths(itemised(corpus.assigned_merge_requests)));
    expect(paths(itemised(sources.authoredMRs))).toEqual(paths(itemised(corpus.authored_merge_requests)));
    expect(paths(itemised(sources.reviewedMRs))).toEqual(paths(itemised(corpus.reviewed_merge_requests)));
  });
});

describe('diffSources', () => {
  it('keeps every public record of each family, and reaches no private one', () => {
    keepsEveryPublicMergeRequest(diffSources(corpus));
  });

  it('leaves every project path in place for the project filter', () => {
    const whole = paths(itemised(corpus.authored_merge_requests));

    expect(paths(diffSources(corpus).publicAuthoredMergeRequests)).toEqual(whole);
    expect(new Set(whole).size).toBeGreaterThan(1);
  });

  it('leaves the language tally unchanged', () => {
    const sources = diffSources(corpus);

    for (const [projected, whole] of [
      [sources.publicAssignedMergeRequests, itemised(corpus.assigned_merge_requests)],
      [sources.publicAuthoredMergeRequests, itemised(corpus.authored_merge_requests)],
      [sources.publicReviewedMergeRequests, itemised(corpus.reviewed_merge_requests)],
    ] as const) {
      expect(languageTally(projected)).toEqual(languageTally(whole));
    }

    expect(languageTally(itemised(corpus.authored_merge_requests)).languages.length).toBeGreaterThan(1);
  });
});

describe('socialNetworkSources', () => {
  const whole: InteractionSources = {
    publicAuthoredMergeRequests: itemised(corpus.authored_merge_requests),
    publicReviewedMergeRequests: itemised(corpus.reviewed_merge_requests),
    publicIssueRecords: itemised(corpus.issues),
    publicEpicRecords: itemised(corpus.epics),
  };

  it('keeps every public record of each family, and reaches no private one', () => {
    const sources = socialNetworkSources(corpus);

    expect(sources.publicAuthoredMergeRequests).toHaveLength(itemised(corpus.authored_merge_requests).length);
    expect(sources.publicReviewedMergeRequests).toHaveLength(itemised(corpus.reviewed_merge_requests).length);
    expect(sources.publicIssueRecords).toHaveLength(itemised(corpus.issues).length);
    expect(sources.publicEpicRecords).toHaveLength(itemised(corpus.epics).length);

    expect(sources.publicAuthoredMergeRequests.length).toBeLessThan(population(corpus.authored_merge_requests).length);
    expect(sources.publicIssueRecords.length).toBeLessThan(population(corpus.issues).length);
  });

  it.each(['comments', 'reviews_received', 'reviews_given'] as const)(
    'leaves the %s ranking unchanged, so the chart reads the same',
    (activity) => {
      const filter = { dimension: 'all', path: 'all' } as const;
      const ranked = interactions(socialNetworkSources(corpus), activity, filter, reader);

      expect(ranked).toEqual(interactions(whole, activity, filter, reader));
      expect(ranked).not.toHaveLength(0);
    },
  );

  it('leaves the project select offering the same paths', () => {
    const offered = interactionPaths(socialNetworkSources(corpus), 'all');

    expect(offered).toEqual(interactionPaths(whole, 'all'));
    expect(offered.length).toBeGreaterThan(1);
  });
});

describe('mrCollaboratorSources', () => {
  it('keeps every public record of each family, and reaches no private one', () => {
    keepsEveryPublicMergeRequest(mrCollaboratorSources(corpus));
  });

  it('leaves the ranking, and the count the sentence above it quotes, unchanged on all three families', () => {
    const sources = mrCollaboratorSources(corpus);
    const ranking = (mergeRequests: CommittedMergeRequest[], role: MergeRequestRole) =>
      commitCollaborators(mergeRequests, reader, role).map(({ username, commitCount, mergeRequests: credited }) => [
        username,
        commitCount,
        credited.length,
      ]);

    for (const [role, projected, entire] of [
      ['assigned', sources.publicAssignedMergeRequests, itemised(corpus.assigned_merge_requests)],
      ['authored', sources.publicAuthoredMergeRequests, itemised(corpus.authored_merge_requests)],
      ['reviewed', sources.publicReviewedMergeRequests, itemised(corpus.reviewed_merge_requests)],
    ] as const) {
      expect(ranking(projected, role)).toEqual(ranking(entire, role));
      expect(ranking(projected, role)).not.toHaveLength(0);
    }
  });
});

describe('achievementSources', () => {
  const { achievements: _, ...capabilitiesBeforeAchievements } = corpus.run_capabilities;

  const reportWith = (
    awards: PublishedData['awards'],
    capabilities: PublishedData['run_capabilities'] = corpus.run_capabilities,
  ): PublishedData => ({ ...corpus, run_capabilities: capabilities, awards });

  it.each([
    [
      'the run could not trust GitLab’s answer',
      reportWith(AWARDS.contributor, { ...capabilitiesBeforeAchievements, achievements: false }),
    ],
    ['the report predates the achievements capability', reportWith(AWARDS.contributor, capabilitiesBeforeAchievements)],
    ['the report carries no awards', reportWith(undefined)],
  ])('offers no achievements where %s', (_case, report) => {
    expect(achievementSources(report)).toBeUndefined();
  });
});
