import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { activityDays, monthlyFigures, streakFigures, timeOfDayFigures, weekdayFigures } from '../figures/activity';
import { recomputedDurationsInHours } from '../figures/mergeRequestDurations';
import { topCollaborators } from '../overview/collaboratorScores';
import { activitySources, collaborationSources, languageSources, mergeSpeedSources } from './insightSources';
import { itemised, population } from './population';

const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
  contributions: corpus.contributions,
};

describe('activitySources', () => {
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

  it('reach no private record at all, public bucket in and public bucket out', () => {
    expect(collaborationSources(corpus).publicAuthoredMergeRequests).toHaveLength(
      itemised(corpus.authored_merge_requests).length,
    );
    expect(languageSources(corpus).publicAuthoredMergeRequests).toHaveLength(
      itemised(corpus.authored_merge_requests).length,
    );
  });
});
