import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import type { epicsSchema } from '~/cli/epics/epics_etl';
import type { issuesSchema } from '~/cli/issues/issue_etl';
import type { mergeRequestsSchema } from '~/cli/merge_request/merge_request_etl';
import { epicFields, issueFields, itemised, mergeRequestFields, population, withheld } from './population';

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type PublicMergeRequest = MergeRequests['publicMergeRequests'][number];
type PrivateMergeRequest = MergeRequests['privateMergeRequests'][number];

const publicMR = (mrId: string) => ({ mrId, title: `title of ${mrId}` }) as unknown as PublicMergeRequest;
const privateMR = (mrId: string) => ({ mrId }) as unknown as PrivateMergeRequest;

const mergeRequests = (
  publicMergeRequests: PublicMergeRequest[],
  privateMergeRequests: PrivateMergeRequest[] = [],
): MergeRequests => ({
  publicMergeRequests,
  privateMergeRequests,
});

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

describe('withheld', () => {
  it('counts the private bucket alone', () => {
    expect(withheld(mergeRequests([publicMR('1')], [privateMR('2'), privateMR('3')]))).toBe(2);
  });

  it('counts the private bucket of every family', () => {
    expect(withheld(issues([{ n: 1 }], [{ n: 2 }]))).toBe(1);
    expect(withheld(epics([{ n: 1 }], [{ n: 2 }, { n: 3 }]))).toBe(2);
  });

  it('counts only what a reading keeps, for a panel that withholds per role', () => {
    expect(withheld(mergeRequests([publicMR('1')], [privateMR('2'), privateMR('3')]), (mr) => mr.mrId === '3')).toBe(1);
  });

  it('is nothing for a family withholding nothing, and for one this run never fetched', () => {
    expect(withheld(mergeRequests([publicMR('1')]))).toBe(0);
    expect(withheld(undefined)).toBe(0);
  });
});

describe('the two calls together', () => {
  // The `@ts-expect-error` below is the same policy as a type, so `pnpm compile:vue` fails on that half.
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
  const timestamped = mergeRequests(
    [{ createdAt: 'opened 1', title: 'title of 1' } as unknown as PublicMergeRequest],
    [{ createdAt: 'opened 2' } as unknown as PrivateMergeRequest],
  );

  it('projects both buckets, so a private aggregate is still a figure over the whole population', () => {
    expect(population(mergeRequestFields(timestamped, { shared: ['createdAt'] }))).toEqual([
      { createdAt: 'opened 1' },
      { createdAt: 'opened 2' },
    ]);
  });

  it('keeps the shape the population and itemised readings need', () => {
    expect(itemised(mergeRequestFields(timestamped, { shared: ['createdAt'] }))).toEqual([{ createdAt: 'opened 1' }]);
  });

  it('names the buckets of a family the way that family names them', () => {
    expect(
      issueFields(issues([{ createdAt: 'a', title: 't' }], [{ createdAt: 'b' }]), { shared: ['createdAt'] }),
    ).toEqual({
      publicIssues: [{ createdAt: 'a' }],
      privateIssues: [{ createdAt: 'b' }],
    });
    expect(epicFields(epics([{ closedAt: 'c', title: 't' }], [{ closedAt: 'd' }]), { shared: ['closedAt'] })).toEqual({
      publicEpics: [{ closedAt: 'c' }],
      privateEpics: [{ closedAt: 'd' }],
    });
  });
});

describe('the asymmetric projection', () => {
  const timestamped = mergeRequests(
    [{ createdAt: 'opened 1', title: 'title of 1', webUrl: 'https://x/1' } as unknown as PublicMergeRequest],
    [{ createdAt: 'opened 2' } as unknown as PrivateMergeRequest],
  );

  it('carries the shared keys on both arms and the public-only ones on the public arm', () => {
    expect(mergeRequestFields(timestamped, { shared: ['createdAt'], publicOnly: ['title'] })).toEqual({
      publicMergeRequests: [{ createdAt: 'opened 1', title: 'title of 1' }],
      privateMergeRequests: [{ createdAt: 'opened 2' }],
    });
  });

  it('leaves a public-only key the reading did not name behind', () => {
    const projected = itemised(mergeRequestFields(timestamped, { shared: ['createdAt'], publicOnly: ['title'] }));

    expect(projected[0]).not.toHaveProperty('webUrl');
  });

  it('offers the same pair to the other two families', () => {
    expect(
      issueFields(issues([{ createdAt: 'a', title: 't' }], [{ createdAt: 'b' }]), {
        shared: ['createdAt'],
        publicOnly: ['title'],
      }),
    ).toEqual({
      publicIssues: [{ createdAt: 'a', title: 't' }],
      privateIssues: [{ createdAt: 'b' }],
    });
    expect(
      epicFields(epics([{ closedAt: 'c', title: 't' }], [{ closedAt: 'd' }]), {
        shared: ['closedAt'],
        publicOnly: ['title'],
      }),
    ).toEqual({
      publicEpics: [{ closedAt: 'c', title: 't' }],
      privateEpics: [{ closedAt: 'd' }],
    });
  });

  it('takes a public-only field on the public arm alone', () => {
    // @ts-expect-error -- `title` is on the public merge request alone, so it is not a shared key
    mergeRequestFields(timestamped, { shared: ['title'] });

    // @ts-expect-error -- and a key the public record does not declare is on neither arm
    mergeRequestFields(timestamped, { shared: ['createdAt'], publicOnly: ['nowhere'] });
  });
});
