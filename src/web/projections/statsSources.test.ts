import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { storedDurationsInHours } from '../figures/mergeRequestDurations';
import { itemCycleTimePoints, mergeRequestCycleTimePoints } from '../stats/cycleTime';
import {
  byPath,
  filterOptions as itemFilterOptions,
  matchingFilter as itemsMatchingFilter,
  itemTotals,
  privateSummary as privateItemSummary,
  topLabels,
} from '../stats/issueEpicStats';
import {
  assignedTo,
  milestoneItemTotals,
  monthlyItemTotals,
  mostCommented,
  weightItemTotals,
} from '../stats/issueEpicTrends';
import {
  byProject,
  filterOptions,
  matchingFilter,
  mergeRequestTotals,
  privateSummary,
} from '../stats/mergeRequestStats';
import { largestMergeRequest, milestoneTotals, monthlyTotals } from '../stats/mergeRequestTrends';
import { type BucketPair, itemised, population } from './population';
import {
  issueEpicStatSources,
  issueEpicTrendSources,
  itemCycleTimeSources,
  mergeRequestCycleTimeSources,
  mergeRequestStatSources,
  mergeRequestTrendSources,
} from './statsSources';

const keepsEveryRecord = (projected: BucketPair<object, object>, family: BucketPair<object, object>) => {
  expect(population(projected)).toHaveLength(population(family).length);
  expect(itemised(projected)).toHaveLength(itemised(family).length);
  expect(itemised(projected).length).toBeLessThan(population(projected).length);
};

describe('mergeRequestCycleTimeSources', () => {
  it('keeps every record of every family, public and private alike', () => {
    const sources = mergeRequestCycleTimeSources(corpus);

    keepsEveryRecord(sources.assignedMergeRequests, corpus.assigned_merge_requests);
    keepsEveryRecord(sources.authoredMergeRequests, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMergeRequests, corpus.reviewed_merge_requests);
  });

  it('plots the same dots as the whole buckets did, private records included', () => {
    const sources = mergeRequestCycleTimeSources(corpus);

    expect(mergeRequestCycleTimePoints(population(sources.authoredMergeRequests), 'days')).toEqual(
      mergeRequestCycleTimePoints(population(corpus.authored_merge_requests), 'days'),
    );
    expect(mergeRequestCycleTimePoints(itemised(sources.reviewedMergeRequests), 'days')).toEqual(
      mergeRequestCycleTimePoints(itemised(corpus.reviewed_merge_requests), 'days'),
    );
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

describe('itemCycleTimeSources', () => {
  it('keeps every issue and epic, public and private alike', () => {
    const { issues, epics } = itemCycleTimeSources(corpus);

    keepsEveryRecord(issues, corpus.issues);
    keepsEveryRecord(epics, corpus.epics);
  });

  it('plots the same dots as the whole buckets did, for issues and for epics', () => {
    const { issues, epics } = itemCycleTimeSources(corpus);

    expect(itemCycleTimePoints(population(issues), 'days')).toEqual(
      itemCycleTimePoints(population(corpus.issues), 'days'),
    );
    expect(itemCycleTimePoints(population(epics), 'days')).toEqual(
      itemCycleTimePoints(population(corpus.epics), 'days'),
    );
  });
});
