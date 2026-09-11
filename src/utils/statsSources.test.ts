import { describe, expect, it } from 'vitest';
import { itemCycleTimePoints, mergeRequestCycleTimePoints } from '../components/graphs/cycleTime';
import { carried, publishedCorpus as corpus } from '../node/testing/corpus';
import {
  byPath,
  filterOptions as itemFilterOptions,
  matchingFilter as itemsMatchingFilter,
  itemTotals,
  privateSummary as privateItemSummary,
  topLabels,
} from './issueEpicStats';
import { assignedTo, milestoneItemTotals, monthlyItemTotals, mostCommented, weightItemTotals } from './issueEpicTrends';
import { byProject, filterOptions, matchingFilter, mergeRequestTotals, privateSummary } from './mergeRequestStats';
import { largestMergeRequest, milestoneTotals, monthlyTotals } from './mergeRequestTrends';
import { type BucketPair, itemised, population } from './population';
import { calculateReviewTimeStats } from './reviewTimeStats';
import {
  issueEpicStatSources,
  issueEpicTrendSources,
  itemCycleTimeSources,
  mergeRequestCycleTimeSources,
  mergeRequestStatSources,
  mergeRequestTrendSources,
} from './statsSources';

/**
 * A projection keeps the family it came from: as many public records as the public bucket, as many
 * in all as the population, and fewer public than that — so the private half really did reach it.
 */
const keepsEveryRecord = (projected: BucketPair<object, object>, family: BucketPair<object, object>) => {
  expect(population(projected)).toHaveLength(population(family).length);
  expect(itemised(projected)).toHaveLength(itemised(family).length);
  expect(itemised(projected).length).toBeLessThan(population(projected).length);
};

const MR_FAMILIES = ['assigned_merge_requests', 'authored_merge_requests', 'reviewed_merge_requests'] as const;

// Every claim below is about a projection that still reaches private records. On a corpus with
// none to reach, none of them costs anything.
it('has a private record in every family the stats page reads, so counting them is a claim worth making', () => {
  for (const family of MR_FAMILIES) {
    expect(corpus[family].privateMergeRequests.length).toBeGreaterThan(0);
  }
  expect(corpus.issues.privateIssues.length).toBeGreaterThan(0);
  expect(corpus.epics.privateEpics.length).toBeGreaterThan(0);
});

describe('mergeRequestCycleTimeSources', () => {
  const CONTENT = ['authorUsername', 'labels', 'projectName', 'reviewerUsernames', 'title', 'webUrl'];
  const SPAN = ['createdAt', 'mergedAt', 'private'];

  it('carries the span on both buckets and what the detail panel names a record by on the public one', () => {
    const sources = mergeRequestCycleTimeSources(corpus);

    expect(carried(itemised(sources.authoredMergeRequests))).toEqual([...CONTENT, ...SPAN].sort());
    expect(carried(sources.authoredMergeRequests.privateMergeRequests)).toEqual(SPAN);
  });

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
  const FOLDED = ['commitCount', 'mergedAt', 'private', 'projectId', 'reviewDurationSeconds', 'totalLinesAdded', 'totalLinesDeleted']; // prettier-ignore
  // The milestone among them: the filter offers a private record none, so its arm never carries one.
  const LISTED = ['authorUsername', 'milestone', 'projectName', 'title', 'webUrl'];

  it('carries what is folded on both buckets and what is listed on the public one', () => {
    const sources = mergeRequestStatSources(corpus);

    expect(carried(itemised(sources.authoredMergeRequests))).toEqual([...FOLDED, ...LISTED].sort());
    expect(carried(sources.authoredMergeRequests.privateMergeRequests)).toEqual(FOLDED);
  });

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
    expect(calculateReviewTimeStats(projected, 'median')).toBe(calculateReviewTimeStats(whole, 'median'));
    expect(calculateReviewTimeStats(projected, 'average')).toBe(calculateReviewTimeStats(whole, 'average'));
  });

  it('leaves the filter offering the same months and milestones, and matching the same records', () => {
    const projected = population(mergeRequestStatSources(corpus).authoredMergeRequests);
    const whole = population(corpus.authored_merge_requests);

    for (const filterType of ['month', 'milestone'] as const) {
      const options = filterOptions(whole, filterType);

      expect(filterOptions(projected, filterType)).toEqual(options);
      expect(options.length).toBeGreaterThan(0);
      for (const option of options) {
        expect(matchingFilter(projected, filterType, option)).toHaveLength(matchingFilter(whole, filterType, option).length); // prettier-ignore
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
  const PLOTTED = ['createdAt', 'mergedAt', 'milestone', 'totalLinesAdded', 'totalLinesDeleted'];
  const LISTED = ['authorUsername', 'title', 'webUrl'];

  it('carries what is plotted on both buckets and what the nested list renders on the public one', () => {
    const sources = mergeRequestTrendSources(corpus);

    expect(carried(itemised(sources.authoredMRs))).toEqual([...PLOTTED, ...LISTED].sort());
    expect(carried(sources.authoredMRs.privateMergeRequests)).toEqual(PLOTTED.sort());
  });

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
        expect(monthlyTotals(population(projected), metric, sortBy)).toEqual(monthlyTotals(population(whole), metric, sortBy)); // prettier-ignore
        expect(milestoneTotals(itemised(projected), metric, sortBy)).toEqual(milestoneTotals(itemised(whole), metric, sortBy)); // prettier-ignore
      }
    }
  });

  it('leaves the largest merge request the same one', () => {
    const projected = itemised(mergeRequestTrendSources(corpus).authoredMRs);

    expect(largestMergeRequest(projected)?.webUrl).toBe(largestMergeRequest(itemised(corpus.authored_merge_requests))?.webUrl); // prettier-ignore
  });
});

describe('issueEpicTrendSources', () => {
  const PLOTTED = ['commentCount', 'createdAt', 'issueTypes', 'milestone', 'weight'];
  const LISTED = ['authorUsername', 'commentCounts', 'title', 'webUrl'];

  it('carries what is plotted on both buckets and what the nested list renders on the public one', () => {
    const { issues, epics } = issueEpicTrendSources(corpus);

    expect(carried(itemised(issues))).toEqual([...PLOTTED, ...LISTED].sort());
    expect(carried(issues.privateIssues)).toEqual(PLOTTED);
    expect(carried(itemised(epics))).toEqual(['commentCount', 'createdAt', 'epicTypes', 'title', 'webUrl']);
    expect(carried(epics.privateEpics)).toEqual(['commentCount', 'createdAt', 'epicTypes']);
  });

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
  /** Which records these are, for the claims below that are about more than how many. A private
   * record is not among them: identity is public-only on both arms of this reading. */
  const named = (records: object[]) => records.flatMap((record) => ('id' in record ? [record.id] : []));

  // `private` among the folded: it is what the panel tells its two halves apart by.
  const ISSUE_FOLDED = ['commentCount', 'createdAt', 'hasBlockingIssues', 'issueTypes', 'milestone', 'private', 'projectId', 'state', 'weight']; // prettier-ignore
  const ISSUE_LISTED = ['authorUsername', 'commentCounts', 'id', 'labels', 'projectFullPath', 'title', 'webUrl'];
  const EPIC_FOLDED = ['commentCount', 'createdAt', 'epicTypes', 'groupId', 'private', 'state'];
  // `id` among the listed on both arms, though a private epic declares one: the listing keys its
  // rows on it and drops the private records first, so no arm of this reading publishes theirs.
  const EPIC_LISTED = ['commentCounts', 'groupFullPath', 'id', 'labels', 'title', 'webUrl'];

  it('carries what the panel folds on both buckets and what the grouped listing renders on the public one', () => {
    const { issues, epics } = issueEpicStatSources(corpus);

    expect(carried(itemised(issues))).toEqual([...ISSUE_FOLDED, ...ISSUE_LISTED].sort());
    expect(carried(issues.privateIssues)).toEqual(ISSUE_FOLDED);
    expect(carried(itemised(epics))).toEqual([...EPIC_FOLDED, ...EPIC_LISTED].sort());
    expect(carried(epics.privateEpics)).toEqual(EPIC_FOLDED);
  });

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
        // The survivors by name where they have one, and by count over the population, which
        // carries private records the projection leaves nothing to name them by.
        expect(named(itemsMatchingFilter(projected, filterType, option))).toEqual(named(itemsMatchingFilter(whole, filterType, option))); // prettier-ignore
        expect(itemsMatchingFilter(projected, filterType, option)).toHaveLength(itemsMatchingFilter(whole, filterType, option).length); // prettier-ignore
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
  it('carries the span on both buckets and the content on the public one, per family', () => {
    const { issues, epics } = itemCycleTimeSources(corpus);

    expect(carried(itemised(issues))).toEqual(['closedAt', 'createdAt', 'hasEpic', 'private', 'projectName', 'state', 'title', 'webUrl', 'weight']); // prettier-ignore
    expect(carried(issues.privateIssues)).toEqual(['closedAt', 'createdAt', 'hasEpic', 'private', 'state', 'weight']);
    expect(carried(itemised(epics))).toEqual(['closedAt', 'createdAt', 'private', 'state', 'title', 'webUrl']);
    expect(carried(epics.privateEpics)).toEqual(['closedAt', 'createdAt', 'private', 'state']);
  });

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
