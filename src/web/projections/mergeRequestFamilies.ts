import type { z } from 'zod';
import type { mergeRequestsSchema } from '~/cli/merge_request/merge_request_bucketing';
import type { PublishedData } from '~/cli/published_data';
import { fields } from './fields';
import { itemised } from './population';

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];

export const publicMergeRequestFamilies = <Key extends keyof PublicMergeRequest>(
  data: PublishedData,
  ...keys: Key[]
) => ({
  publicAssignedMergeRequests: fields(itemised(data.assigned_merge_requests), ...keys),
  publicAuthoredMergeRequests: fields(itemised(data.authored_merge_requests), ...keys),
  publicReviewedMergeRequests: fields(itemised(data.reviewed_merge_requests), ...keys),
});
