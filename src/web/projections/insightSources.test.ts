import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { activityDays, monthlyFigures, streakFigures, timeOfDayFigures, weekdayFigures } from '../figures/activity';
import { recomputedDurationsInHours } from '../figures/mergeRequestDurations';
import { topCollaborators } from '../overview/collaboratorScores';
import { carried } from '../testing/carried';
import { activitySources, collaborationSources, languageSources, mergeSpeedSources } from './insightSources';
import { itemised, population } from './population';

const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
};

describe('activitySources', () => {
  // No suite mounts an island, so a narrowing that dropped a field one needs would go unnoticed.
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

  // No suite mounts the radar, so a dropped field leaves the page compiling and the chart short.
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

  // A bucket with no reader that reaches an island is published for nothing.
  it('reach no private record at all, public bucket in and public bucket out', () => {
    expect(collaborationSources(corpus).publicAuthoredMergeRequests).toHaveLength(
      itemised(corpus.authored_merge_requests).length,
    );
    expect(languageSources(corpus).publicAuthoredMergeRequests).toHaveLength(
      itemised(corpus.authored_merge_requests).length,
    );
  });
});
