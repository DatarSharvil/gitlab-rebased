import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import type { mergeRequestsSchema } from '~/cli/merge_request/merge_request_bucketing';
import { fields } from './fields';

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];

const publicMR = (projectId: string) =>
  ({ projectId, createdAt: `created ${projectId}`, title: `title of ${projectId}` }) as unknown as PublicMergeRequest;

describe('fields', () => {
  it('omits a field the record does not carry rather than adding it as undefined', () => {
    const projected = fields([publicMR('1')], 'projectId', 'mergedAt');

    expect(Object.keys(projected[0])).toEqual(['projectId']);
  });
});
