import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus, CORPUS_YEAR as YEAR } from '~/cli/published_data_double';
import { storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';
import { type BucketPair, itemised, population } from './population';
import { storyData, storySources } from './storySources';

const capabilities = corpus.run_capabilities;

const whole = {
  authoredMergeRequests: corpus.authored_merge_requests,
  reviewedMergeRequests: corpus.reviewed_merge_requests,
  issues: corpus.issues,
  epics: corpus.epics,
  contributions: corpus.contributions,
  awards: corpus.awards,
  username: corpus.user_info.username,
  joinedAt: corpus.user_info.joinedAt,
};

const keepsEveryRecord = (projected: BucketPair<object, object>, family: BucketPair<object, object>) => {
  expect(population(projected)).toHaveLength(population(family).length);
  expect(itemised(projected)).toHaveLength(itemised(family).length);
  expect(itemised(projected).length).toBeLessThan(population(projected).length);
};

describe('storySources', () => {
  it('leaves every figure the frames show unchanged, so the story reads the same', () => {
    const projected = { ...storySources(corpus), username: corpus.user_info.username, joinedAt: whole.joinedAt };
    const asOf = new Date();

    expect(storyFigures(storyYear(projected, YEAR, capabilities, asOf))).toEqual(
      storyFigures(storyYear(whole, YEAR, capabilities, asOf)),
    );
  });

  it('keeps every record of every family, because a count of the year is over private work too', () => {
    const sources = storySources(corpus);

    keepsEveryRecord(sources.authoredMergeRequests, corpus.authored_merge_requests);
    keepsEveryRecord(sources.reviewedMergeRequests, corpus.reviewed_merge_requests);
    keepsEveryRecord(sources.issues, corpus.issues);
    keepsEveryRecord(sources.epics, corpus.epics);
  });

  it('carries no title, address, path or name of private work, only its aggregates', () => {
    const sources = storySources(corpus);
    const keysOf = (records: object[]) => new Set(records.flatMap((record) => Object.keys(record)));

    expect(keysOf(sources.authoredMergeRequests.privateMergeRequests)).toEqual(
      new Set([
        'createdAt',
        'mergedAt',
        'projectId',
        'totalLinesAdded',
        'totalLinesDeleted',
        'pipelineCount',
        'failedJobCount',
      ]),
    );
    expect(keysOf(sources.reviewedMergeRequests.privateMergeRequests)).toEqual(new Set(['createdAt']));
    expect(keysOf(sources.issues.privateIssues)).toEqual(new Set(['createdAt', 'closedAt', 'state', 'commentCount']));
    expect(keysOf(sources.epics.privateEpics)).toEqual(new Set(['createdAt', 'closedAt']));
  });

  it('carries on public work only what the story counts and its collaborators read', () => {
    const sources = storySources(corpus);
    const keysOf = (records: object[]) => new Set(records.flatMap((record) => Object.keys(record)));

    expect(keysOf(sources.authoredMergeRequests.publicMergeRequests)).toEqual(
      new Set([
        'createdAt',
        'mergedAt',
        'projectId',
        'totalLinesAdded',
        'totalLinesDeleted',
        'pipelineCount',
        'failedJobCount',
        'commentCounts',
        'projectName',
        'title',
        'reviewerUsernames',
        'commitCounts',
        'webUrl',
        'projectFullPath',
      ]),
    );
    expect(keysOf(sources.reviewedMergeRequests.publicMergeRequests)).toEqual(
      new Set(['createdAt', 'commentCounts', 'authorUsername']),
    );
    expect(keysOf(sources.issues.publicIssues)).toEqual(
      new Set(['createdAt', 'closedAt', 'state', 'commentCount', 'commentCounts', 'title', 'webUrl']),
    );
    expect(keysOf(sources.epics.publicEpics)).toEqual(new Set(['createdAt', 'closedAt', 'commentCounts']));
    expect(keysOf(sources.contributions?.publicContributions ?? [])).toEqual(
      new Set(['createdAt', 'action', 'projectId', 'projectName', 'projectFullPath']),
    );
    expect(keysOf(sources.contributions?.privateContributions ?? [])).toEqual(new Set(['createdAt', 'action']));
  });

  it('hands the story of its reader only the handle, avatar and join date, and of the run only what it withholds by', () => {
    const { reader, capabilities: handed } = storyData(corpus);

    expect(Object.keys(reader).sort()).toEqual(['avatarUrl', 'joinedAt', 'username']);
    expect(handed).toEqual({ diffStats: corpus.run_capabilities.diffStats });
  });

  it('takes every public-only field from the public record it belongs to', () => {
    const sources = storySources(corpus);
    const pairs = [
      [sources.authoredMergeRequests.publicMergeRequests, itemised(corpus.authored_merge_requests)],
      [sources.reviewedMergeRequests.publicMergeRequests, itemised(corpus.reviewed_merge_requests)],
      [sources.issues.publicIssues, itemised(corpus.issues)],
      [sources.epics.publicEpics, itemised(corpus.epics)],
    ] as const;
    for (const [projected, published] of pairs) {
      expect(projected).toHaveLength(published.length);
      projected.forEach((record, index) => {
        expect(published[index]).toMatchObject(record);
      });
    }
  });

  it('names collaborators only from public work', () => {
    const sources = { ...storySources(corpus), username: corpus.user_info.username };
    const figures = storyFigures(storyYear(sources, YEAR, capabilities));
    const publicPeople = new Set([
      ...itemised(corpus.authored_merge_requests).flatMap((mr) => [
        ...mr.reviewerUsernames,
        ...mr.commentCounts.map((comment) => comment.author),
      ]),
      ...itemised(corpus.reviewed_merge_requests).flatMap((mr) => [
        mr.authorUsername,
        ...mr.commentCounts.map((comment) => comment.author),
      ]),
      ...itemised(corpus.issues).flatMap((issue) => issue.commentCounts.map((comment) => comment.author)),
      ...itemised(corpus.epics).flatMap((epic) => epic.commentCounts.map((comment) => comment.author)),
    ]);

    expect(figures.topCollaborators.length).toBeGreaterThan(0);
    for (const { username } of figures.topCollaborators) {
      expect(publicPeople).toContain(username);
    }
  });
});
