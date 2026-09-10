import { describe, expect, it } from 'vitest';
import { buildFixtures } from '../node/fixtures/builders';
import { buildWorld } from '../node/fixtures/world';
import { EVERY_CAPABILITY } from '../shared/capabilities';
import { activityDays } from './activityDays';
import {
  activitySources,
  collaborationSources,
  languageSources,
  mergeSpeedSources,
  momentumSources,
} from './insightSources';
import { mergeRequestDurationsInHours } from './mergeRequestDurations';
import { itemised, population } from './population';

const YEAR = 2026;

// A corpus rather than a hand-built record: the claim is that a projection loses nothing a figure
// needs, and a record carrying only the fields a test remembered proves that of nothing.
const corpus = buildFixtures(
  buildWorld({
    year: YEAR,
    username: 'rebased-demo',
    instanceUrl: 'https://gitlab.com',
    capabilities: EVERY_CAPABILITY,
    seed: 20261201,
  }),
);

/** Every field any of these records carries, which is what a page would publish by handing them over. */
const carried = (records: object[]): string[] => [...new Set(records.flatMap((record) => Object.keys(record)))].sort();

/** What the page handed over before it projected: whole buckets, under the names a reading uses. */
const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
};

describe('activitySources', () => {
  it('leaves the activity of the year unchanged, so no figure moves', () => {
    expect(activityDays(activitySources(corpus), YEAR)).toEqual(activityDays(whole, YEAR));
  });

  it('carries the timestamps the weighing reads and no other field', () => {
    const sources = activitySources(corpus);

    expect(carried(population(sources.authoredMergeRequests))).toEqual(['createdAt', 'mergedAt']);
    expect(carried(population(sources.reviewedMergeRequests))).toEqual(['createdAt']);
    expect(carried(population(sources.issues))).toEqual(['closedAt', 'createdAt']);
    expect(carried(population(sources.epics))).toEqual(['closedAt', 'createdAt']);
  });

  it('keeps every record, because an active day is an aggregate over private work too', () => {
    const sources = activitySources(corpus);

    expect(population(sources.authoredMergeRequests)).toHaveLength(population(corpus.authored_merge_requests).length);
    expect(itemised(sources.issues)).toHaveLength(itemised(corpus.issues).length);
  });
});

describe('momentumSources', () => {
  it('carries the timestamps each family is counted by and no other field', () => {
    const sources = momentumSources(corpus);

    expect(carried(population(sources.authoredMergeRequests))).toEqual(['createdAt', 'mergedAt']);
    expect(carried(population(sources.issues))).toEqual(['closedAt']);
    expect(carried(population(sources.epics))).toEqual(['closedAt']);
  });
});

describe('mergeSpeedSources', () => {
  it('leaves every duration unchanged, so the gauge reads the same', () => {
    expect(mergeRequestDurationsInHours(mergeSpeedSources(corpus).authoredMergeRequests)).toEqual(
      mergeRequestDurationsInHours(corpus.authored_merge_requests),
    );
  });

  // The gauge quotes how many reviews were given and reads no field of one, so it is handed the
  // count. A bucket passed for its length publishes every record in it.
  it('counts the reviews given rather than handing over the merge requests', () => {
    const sources = mergeSpeedSources(corpus);

    expect(sources.reviewsGiven).toBe(population(corpus.reviewed_merge_requests).length);
    expect(sources).not.toHaveProperty('reviewedMergeRequests');
  });
});

describe('the itemised projections', () => {
  it('carry the collaboration fields of public merge requests alone', () => {
    const sources = collaborationSources(corpus);

    expect(carried(sources.publicAuthoredMergeRequests)).toEqual([
      'commentCounts',
      'commitCounts',
      'reviewerUsernames',
    ]);
    expect(carried(sources.publicReviewedMergeRequests)).toEqual(['authorUsername']);
    expect(sources.username).toBe(corpus.user_info.username);
  });

  it('carry the diff paths of public merge requests alone', () => {
    expect(carried(languageSources(corpus).publicAuthoredMergeRequests)).toEqual(['diffStats']);
  });

  // Content is read off the public bucket, so the private one has no reader — and a bucket with no
  // reader that reaches an island is published for nothing.
  it('reach no private record at all, public bucket in and public bucket out', () => {
    expect(collaborationSources(corpus).publicAuthoredMergeRequests).toHaveLength(
      itemised(corpus.authored_merge_requests).length,
    );
    expect(languageSources(corpus).publicAuthoredMergeRequests).toHaveLength(
      itemised(corpus.authored_merge_requests).length,
    );
  });
});
