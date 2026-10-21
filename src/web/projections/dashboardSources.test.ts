import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { ciTotals } from '../dashboard/code/ciStats';
import { diffImpact, languageShare } from '../dashboard/code/diffImpact';
import { languageTally } from '../dashboard/code/languageTally';
import {
  byPath,
  filterOptions as itemFilterOptions,
  matchingFilter as itemsMatchingFilter,
  itemTotals,
  privateSummary as privateItemSummary,
  topLabels,
} from '../dashboard/issues/issueEpicStats';
import {
  assignedTo,
  milestoneItemTotals,
  monthlyItemTotals,
  mostCommented,
  weightItemTotals,
} from '../dashboard/issues/issueEpicTrends';
import {
  byProject,
  filterOptions,
  matchingFilter,
  mergeRequestTotals,
  privateSummary,
} from '../dashboard/mergeRequests/mergeRequestStats';
import { largestMergeRequest, milestoneTotals, monthlyTotals } from '../dashboard/mergeRequests/mergeRequestTrends';
import { type InteractionSources, interactionPaths, interactions } from '../dashboard/people/interactions';
import {
  type CommittedMergeRequest,
  commitCollaborators,
  type MergeRequestRole,
} from '../dashboard/people/mrCollaborators';
import { activityDays, monthlyFigures, streakFigures, timeOfDayFigures, weekdayFigures } from '../figures/activity';
import { recomputedDurationsInHours, storedDurationsInHours } from '../figures/mergeRequestDurations';
import {
  activitySources,
  ciSources,
  diffSources,
  issueEpicStatSources,
  issueEpicTrendSources,
  mergeRequestStatSources,
  mergeRequestTrendSources,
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
  it('keeps every record of every family, public and private alike', () => {
    const sources = mergeRequestStatSources(corpus);

    keepsEveryRecord(sources.assignedMergeRequests, corpus.assigned_merge_requests);
    keepsEveryRecord(sources.authoredMergeRequests, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMergeRequests, corpus.reviewed_merge_requests);
  });

  it('leaves every figure the panel quotes unchanged', () => {
    const projected = population(mergeRequestStatSources(corpus).authoredMergeRequests);
    const whole = population(corpus.authored_merge_requests);

    expect(mergeRequestTotals(projected)).toEqual(mergeRequestTotals(whole));
    expect(privateSummary(projected)).toEqual(privateSummary(whole));
    expect(storedDurationsInHours(projected)).toEqual(storedDurationsInHours(whole));
  });

  it('leaves the filter offering the same months and milestones, and matching the same records', () => {
    const projected = population(mergeRequestStatSources(corpus).authoredMergeRequests);
    const whole = population(corpus.authored_merge_requests);

    for (const filterType of ['month', 'milestone'] as const) {
      const options = filterOptions(whole, filterType);

      expect(filterOptions(projected, filterType)).toEqual(options);
      expect(options.length).toBeGreaterThan(0);
      for (const option of options) {
        expect(matchingFilter(projected, filterType, option)).toHaveLength(
          matchingFilter(whole, filterType, option).length,
        );
      }
    }
  });

  it('leaves the projects grouped the same way, in the same order', () => {
    const grouped = (records: Parameters<typeof byProject>[0]) =>
      [...byProject(records).entries()].map(([projectId, mrs]) => [projectId, mrs.length]);

    expect(grouped(population(mergeRequestStatSources(corpus).authoredMergeRequests))).toEqual(
      grouped(population(corpus.authored_merge_requests)),
    );
  });
});

describe('mergeRequestTrendSources', () => {
  it('keeps every record of every family, public and private alike', () => {
    const sources = mergeRequestTrendSources(corpus);

    keepsEveryRecord(sources.assignedMRs, corpus.assigned_merge_requests);
    keepsEveryRecord(sources.authoredMRs, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMRs, corpus.reviewed_merge_requests);
  });

  it('leaves every series unchanged, in both metrics and against either date', () => {
    const projected = mergeRequestTrendSources(corpus).authoredMRs;
    const whole = corpus.authored_merge_requests;

    for (const metric of ['count', 'lines'] as const) {
      for (const sortBy of ['merged', 'created'] as const) {
        expect(monthlyTotals(population(projected), metric, sortBy)).toEqual(
          monthlyTotals(population(whole), metric, sortBy),
        );
        expect(milestoneTotals(itemised(projected), metric, sortBy)).toEqual(
          milestoneTotals(itemised(whole), metric, sortBy),
        );
      }
    }
  });

  it('leaves the largest merge request the same one', () => {
    const projected = itemised(mergeRequestTrendSources(corpus).authoredMRs);

    expect(largestMergeRequest(projected)?.webUrl).toBe(
      largestMergeRequest(itemised(corpus.authored_merge_requests))?.webUrl,
    );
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
  const named = (records: object[]) => records.flatMap((record) => ('id' in record ? [record.id] : []));

  it('keeps every issue and epic, public and private alike', () => {
    const { issues, epics } = issueEpicStatSources(corpus);

    keepsEveryRecord(issues, corpus.issues);
    keepsEveryRecord(epics, corpus.epics);
  });

  it('leaves every figure the panel quotes unchanged, for issues and for epics', () => {
    const { issues, epics } = issueEpicStatSources(corpus);

    for (const [projected, whole] of [
      [population(issues), population(corpus.issues)],
      [population(epics), population(corpus.epics)],
    ] as const) {
      expect(itemTotals(projected)).toEqual(itemTotals(whole));
      expect(topLabels(projected)).toEqual(topLabels(whole));
      expect(privateItemSummary(projected)).toEqual(privateItemSummary(whole));
    }
  });

  it('leaves the filter offering the same months, milestones and weights, and matching the same records', () => {
    const projected = population(issueEpicStatSources(corpus).issues);
    const whole = population(corpus.issues);

    for (const filterType of ['month', 'milestone', 'weight'] as const) {
      const options = itemFilterOptions(whole, filterType);

      expect(itemFilterOptions(projected, filterType)).toEqual(options);
      expect(options.length).toBeGreaterThan(0);
      for (const option of options) {
        expect(named(itemsMatchingFilter(projected, filterType, option))).toEqual(
          named(itemsMatchingFilter(whole, filterType, option)),
        );
        expect(itemsMatchingFilter(projected, filterType, option)).toHaveLength(
          itemsMatchingFilter(whole, filterType, option).length,
        );
      }
    }
  });

  it('leaves the records grouped under the same paths, holding the same records in the same order', () => {
    const grouped = (records: Parameters<typeof byPath>[0]) =>
      [...byPath(records).entries()].map(([path, items]) => [path, named(items)]);

    expect(grouped(population(issueEpicStatSources(corpus).issues))).toEqual(grouped(population(corpus.issues)));
    expect(grouped(population(issueEpicStatSources(corpus).epics))).toEqual(grouped(population(corpus.epics)));
  });
});

describe('issueEpicTrendSources', () => {
  it('keeps every issue and epic, public and private alike', () => {
    const { issues, epics } = issueEpicTrendSources(corpus);

    keepsEveryRecord(issues, corpus.issues);
    keepsEveryRecord(epics, corpus.epics);
  });

  it('leaves every series unchanged, in both metrics and for both roles', () => {
    const projected = population(issueEpicTrendSources(corpus).issues);
    const whole = population(corpus.issues);

    for (const metric of ['count', 'comments'] as const) {
      for (const assignment of ['Assigned', 'Authored'] as const) {
        const narrowed = assignedTo(projected, assignment);
        const wide = assignedTo(whole, assignment);

        expect(narrowed.length).toBeGreaterThan(0);
        expect(monthlyItemTotals(narrowed, metric)).toEqual(monthlyItemTotals(wide, metric));
        expect(milestoneItemTotals(narrowed, metric)).toEqual(milestoneItemTotals(wide, metric));
        expect(weightItemTotals(narrowed, metric)).toEqual(weightItemTotals(wide, metric));
      }
    }
  });

  it('leaves the same epic series, which is plotted off `epicTypes` instead', () => {
    const projected = assignedTo(population(issueEpicTrendSources(corpus).epics), 'Authored');

    expect(monthlyItemTotals(projected, 'comments')).toEqual(
      monthlyItemTotals(assignedTo(population(corpus.epics), 'Authored'), 'comments'),
    );
  });

  it('leaves the hottest issue and epic the same ones', () => {
    const { issues, epics } = issueEpicTrendSources(corpus);

    expect(mostCommented(itemised(issues))[0]?.webUrl).toBe(mostCommented(itemised(corpus.issues))[0]?.webUrl);
    expect(mostCommented(itemised(epics))[0]?.webUrl).toBe(mostCommented(itemised(corpus.epics))[0]?.webUrl);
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

  it('leaves the language tally, the diff totals and the language bar unchanged', () => {
    const sources = diffSources(corpus);

    for (const [projected, whole] of [
      [sources.publicAssignedMergeRequests, itemised(corpus.assigned_merge_requests)],
      [sources.publicAuthoredMergeRequests, itemised(corpus.authored_merge_requests)],
      [sources.publicReviewedMergeRequests, itemised(corpus.reviewed_merge_requests)],
    ] as const) {
      expect(languageTally(projected)).toEqual(languageTally(whole));
      expect(diffImpact(projected)).toEqual(diffImpact(whole));
      expect(languageShare(languageTally(projected))).toEqual(languageShare(languageTally(whole)));
    }

    expect(diffImpact(itemised(corpus.authored_merge_requests)).total).toBeGreaterThan(0);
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
