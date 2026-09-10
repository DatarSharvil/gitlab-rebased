import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import type { epicsSchema } from '../node/epics/epics_etl';
import type { issuesSchema } from '../node/issues/issue_etl';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';
import { epicFields, issueFields, itemised, mergeRequestFields, population } from './population';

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

describe('the bucket-pair projections', () => {
  // Timestamps rather than the titles above, because a projection may only name a field both
  // records of the family declare, and a title is on the public one alone.
  const timestamped = mergeRequests(
    [{ createdAt: 'opened 1', title: 'title of 1' } as unknown as PublicMergeRequest],
    [{ createdAt: 'opened 2' } as unknown as PrivateMergeRequest],
  );

  it('projects both buckets, so a private aggregate is still a figure over the whole population', () => {
    expect(population(mergeRequestFields(timestamped, 'createdAt'))).toEqual([
      { createdAt: 'opened 1' },
      { createdAt: 'opened 2' },
    ]);
  });

  // The pair shape, not a flat list: `itemised` stays the only way to a public record and
  // `population` the only way to a figure over both.
  it('keeps the shape the population and itemised readings need', () => {
    expect(itemised(mergeRequestFields(timestamped, 'createdAt'))).toEqual([{ createdAt: 'opened 1' }]);
  });

  it('names the buckets of a family the way that family names them', () => {
    expect(issueFields(issues([{ createdAt: 'a', title: 't' }], [{ createdAt: 'b' }]), 'createdAt')).toEqual({
      publicIssues: [{ createdAt: 'a' }],
      privateIssues: [{ createdAt: 'b' }],
    });
    expect(epicFields(epics([{ closedAt: 'c', title: 't' }], [{ closedAt: 'd' }]), 'closedAt')).toEqual({
      publicEpics: [{ closedAt: 'c' }],
      privateEpics: [{ closedAt: 'd' }],
    });
  });

  // Only a field both records declare: a projection reaching a public-only field would give the
  // private bucket a key its schema never had, which is the shape a leak takes.
  it('accepts only a field both records of the family declare', () => {
    // @ts-expect-error -- `title` is on the public merge request alone
    mergeRequestFields(timestamped, 'title');
  });
});
