import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { storyFigures } from '../index/storyFigures';
import { type BucketPair, itemised, population } from './population';
import { storySources } from './storySources';

const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
  contributions: corpus.contributions,
  username: corpus.user_info.username,
};

const keepsEveryRecord = (projected: BucketPair<object, object>, family: BucketPair<object, object>) => {
  expect(population(projected)).toHaveLength(population(family).length);
  expect(itemised(projected)).toHaveLength(itemised(family).length);
  expect(itemised(projected).length).toBeLessThan(population(projected).length);
};

describe('storySources', () => {
  it('leaves every figure the slides show unchanged, so the story reads the same', () => {
    const projected = { ...storySources(corpus), username: corpus.user_info.username };

    expect(storyFigures(projected, YEAR)).toEqual(storyFigures(whole, YEAR));
  });

  it('keeps every record of every family, because a count of the year is over private work too', () => {
    const sources = storySources(corpus);

    keepsEveryRecord(sources.authoredMergeRequests, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMergeRequests, corpus.reviewed_merge_requests);
    keepsEveryRecord(sources.issues, corpus.issues);
    keepsEveryRecord(sources.epics, corpus.epics);
  });
});
