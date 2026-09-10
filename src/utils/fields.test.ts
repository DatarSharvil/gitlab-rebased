import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';
import { fields } from './fields';

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];

const publicMR = (mrId: string) =>
  ({ mrId, createdAt: `created ${mrId}`, title: `title of ${mrId}` }) as unknown as PublicMergeRequest;

describe('fields', () => {
  it('keeps the named fields and drops the rest', () => {
    expect(fields([publicMR('1')], 'mrId')).toEqual([{ mrId: '1' }]);
  });

  // A page projects for every record, so a projection that invents a key invents it thousands of
  // times over — and an explicit undefined is a key the record never carried.
  it('omits a field the record does not carry rather than adding it as undefined', () => {
    const projected = fields([publicMR('1')], 'mrId', 'mergedAt');

    expect(Object.keys(projected[0])).toEqual(['mrId']);
  });

  it('leaves the records it read untouched, so a second projection sees the same bucket', () => {
    const records = [publicMR('1')];
    fields(records, 'mrId');

    expect(records[0].title).toBe('title of 1');
  });

  it('narrows the element type to the fields asked for', () => {
    expectTypeOf(fields([publicMR('1')], 'mrId')).toEqualTypeOf<Pick<PublicMergeRequest, 'mrId'>[]>();
  });
});
