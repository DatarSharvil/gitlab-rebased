import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import type { epicsSchema } from '../node/epics/epics_etl';
import type { issuesSchema } from '../node/issues/issue_etl';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';
import { itemised, population } from './population';

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type PublicMergeRequest = MergeRequests['publicMergeRequests'][number];
type PrivateMergeRequest = MergeRequests['privateMergeRequests'][number];

// Records carry only the fields these tests read, but they keep the schema types, because the
// claim under test is as much about what a caller may reach for as about what it counts.
const publicMR = (mrId: string) => ({ mrId, title: `title of ${mrId}` }) as unknown as PublicMergeRequest;
const privateMR = (mrId: string) => ({ mrId }) as unknown as PrivateMergeRequest;

const mergeRequests = (
  publicMergeRequests: PublicMergeRequest[],
  privateMergeRequests: PrivateMergeRequest[] = [],
): MergeRequests => ({ publicMergeRequests, privateMergeRequests });

const issues = (publicIssues: unknown[], privateIssues: unknown[]) =>
  ({ publicIssues, privateIssues }) as unknown as z.infer<typeof issuesSchema>;
const epics = (publicEpics: unknown[], privateEpics: unknown[]) =>
  ({ publicEpics, privateEpics }) as unknown as z.infer<typeof epicsSchema>;

describe('population', () => {
  it('counts a private record, because a count is an aggregate not content', () => {
    expect(population(mergeRequests([publicMR('1')], [privateMR('2')]))).toHaveLength(2);
  });

  it('reads both buckets of every family, so no panel quotes a public-only figure', () => {
    expect(population(issues([{ n: 1 }], [{ n: 2 }]))).toHaveLength(2);
    expect(population(epics([{ n: 1 }], [{ n: 2 }]))).toHaveLength(2);
  });

  it('orders the public bucket ahead of the private one', () => {
    expect(population(mergeRequests([publicMR('1')], [privateMR('2')])).map((mr) => mr.mrId)).toEqual(['1', '2']);
  });

  it('is empty for a family this run never fetched', () => {
    expect(population(undefined)).toEqual([]);
  });
});

describe('itemised', () => {
  it('returns the public bucket alone, so no private record can be itemised', () => {
    expect(itemised(mergeRequests([publicMR('1')], [privateMR('2')])).map((mr) => mr.mrId)).toEqual(['1']);
  });

  it('is empty for a family this run never fetched', () => {
    expect(itemised(undefined)).toEqual([]);
  });
});

describe('the two calls together', () => {
  // The assertion is the policy at runtime; the `@ts-expect-error` below it is the same policy
  // stated as a type, so `pnpm compile:vue` is what fails when that half stops holding.
  it('offers content on the itemised call only, so publishing a private title cannot compile', () => {
    const authored = mergeRequests([publicMR('1')], [privateMR('2')]);

    expect(itemised(authored).map((mr) => mr.title)).toEqual(['title of 1']);

    // @ts-expect-error a population element may be private, and a private record carries no title.
    population(authored).map((mr) => mr.title);
  });

  it('returns an array of its own from either call, so a caller cannot mutate the props behind it', () => {
    const bucket = [publicMR('1')];

    population(mergeRequests(bucket)).push(publicMR('2'));
    itemised(mergeRequests(bucket)).push(publicMR('3'));

    expect(bucket).toHaveLength(1);
  });
});
