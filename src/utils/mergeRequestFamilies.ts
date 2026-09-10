import type { z } from 'zod';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';
import type { PublishedData } from '../node/published_data';
import { fields } from './fields';
import { itemised } from './population';

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];

/**
 * The three merge request families, itemised and projected alike. Four islands switch between them
 * and hand whichever is selected to the same figure, so one field list covers all three — and each
 * of those figures sums itemised content, which is why the public bucket alone comes out.
 */
export const publicMergeRequestFamilies = <Key extends keyof PublicMergeRequest>(
  data: PublishedData,
  ...keys: Key[]
) => ({
  publicAssignedMergeRequests: fields(itemised(data.assigned_merge_requests), ...keys),
  publicAuthoredMergeRequests: fields(itemised(data.authored_merge_requests), ...keys),
  publicReviewedMergeRequests: fields(itemised(data.reviewed_merge_requests), ...keys),
});
