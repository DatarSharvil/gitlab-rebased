import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { carried } from '../testing/carried';
import { storyFigures } from '../utils/storyFigures';
import { type BucketPair, itemised, population } from './population';
import { storySources } from './storySources';

/** What the page handed over before it projected: whole buckets, under the names the reading uses. */
const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
  username: corpus.user_info.username,
};

/**
 * A projection keeps the family it came from: as many public records as the public bucket, as many
 * in all as the population, and fewer public than that — so the private half really did reach it.
 */
const keepsEveryRecord = (projected: BucketPair<object, object>, family: BucketPair<object, object>) => {
  expect(population(projected)).toHaveLength(population(family).length);
  expect(itemised(projected)).toHaveLength(itemised(family).length);
  expect(itemised(projected).length).toBeLessThan(population(projected).length);
};

// Half the claims below are about a projection that still reaches private records. On a corpus with
// none to reach, they cost nothing.
it('has a private record in every family the story reads, so counting them is a claim worth making', () => {
  expect(corpus.authored_merge_requests.privateMergeRequests.length).toBeGreaterThan(0);
  expect(corpus.reviewed_merge_requests.privateMergeRequests.length).toBeGreaterThan(0);
  expect(corpus.issues.privateIssues.length).toBeGreaterThan(0);
  expect(corpus.epics.privateEpics.length).toBeGreaterThan(0);
});

describe('storySources', () => {
  it('leaves every figure the slides show unchanged, so the story reads the same', () => {
    const projected = { ...storySources(corpus), username: corpus.user_info.username };

    expect(storyFigures(projected, YEAR)).toEqual(storyFigures(whole, YEAR));
  });

  describe('the authored merge requests', () => {
    // The line totals, the project count and the busiest month are aggregates over private work
    // too; the project name, the reviewers, the commit authors and the file types are content.
    const AGGREGATES = ['createdAt', 'mergedAt', 'projectId', 'totalLinesAdded', 'totalLinesDeleted'];
    const CONTENT = ['commitCounts', 'fileTypeCounts', 'projectName', 'reviewerUsernames'];

    it('carries what is counted on both buckets and what is itemised on the public one', () => {
      const { authoredMergeRequests } = storySources(corpus);

      expect(carried(itemised(authoredMergeRequests))).toEqual([...AGGREGATES, ...CONTENT].sort());
      expect(carried(authoredMergeRequests.privateMergeRequests)).toEqual(AGGREGATES);
    });
  });

  describe('the reviewed merge requests', () => {
    // A private merge request carries how many comments it drew but not who left them, so the
    // reader's own comment count is over the public bucket alone.
    const AGGREGATES = ['createdAt', 'projectId'];
    const CONTENT = ['authorUsername', 'commentCounts'];

    it('carries what is counted on both buckets and what is itemised on the public one', () => {
      const { reviewedMergeRequests } = storySources(corpus);

      expect(carried(itemised(reviewedMergeRequests))).toEqual([...AGGREGATES, ...CONTENT].sort());
      expect(carried(reviewedMergeRequests.privateMergeRequests)).toEqual(AGGREGATES);
    });
  });

  // The story shows a count of each and weighs a day's activity by the two timestamps. It renders
  // no issue and no epic, so neither bucket carries a field the other does not.
  it('carries the two timestamps of an issue and an epic and no other field', () => {
    const { issues, epics } = storySources(corpus);

    expect(carried(population(issues))).toEqual(['closedAt', 'createdAt']);
    expect(carried(population(epics))).toEqual(['closedAt', 'createdAt']);
  });

  it('keeps every record of every family, because a count of the year is over private work too', () => {
    const sources = storySources(corpus);

    keepsEveryRecord(sources.authoredMergeRequests, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMergeRequests, corpus.reviewed_merge_requests);
    keepsEveryRecord(sources.issues, corpus.issues);
    keepsEveryRecord(sources.epics, corpus.epics);
  });
});
