import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { activityDays, monthlyFigures, streakFigures, timeOfDayFigures, weekdayFigures } from '../figures/activity';
import { mergeRequestDurationsInHours } from '../figures/mergeRequestDurations';
import { topCollaborators } from '../overview/collaboratorScores';
import { carried } from '../testing/carried';
import { activitySources, collaborationSources, languageSources, mergeSpeedSources } from './insightSources';
import { itemised, population } from './population';

/** What the page handed over before it projected: whole buckets, under the names a reading uses. */
const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
};

describe('activitySources', () => {
  // One claim per figure the projection is read for. A narrowing that dropped a field one of them
  // needs would leave every other bundle intact, and no suite mounts an island to notice.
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

  // No suite mounts the radar, so a narrowing that dropped a field one of its axes reads would
  // leave the page compiling and the chart short of a collaborator.
  it('leave the collaborators the radar plots unchanged', () => {
    const sources = collaborationSources(corpus);
    const plotted = topCollaborators(
      sources.publicAuthoredMergeRequests,
      sources.publicReviewedMergeRequests,
      sources.username,
    );

    expect(plotted).toEqual(
      topCollaborators(
        itemised(corpus.authored_merge_requests),
        itemised(corpus.reviewed_merge_requests),
        corpus.user_info.username,
      ),
    );
    expect(plotted).not.toHaveLength(0);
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
