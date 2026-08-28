import type { z } from 'zod';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type MergeRequest = MergeRequests['publicMergeRequests'][number] | MergeRequests['privateMergeRequests'][number];

export function calculateReviewTimeStats(mergeRequests: MergeRequest[], metric: 'median' | 'average'): number {
  if (mergeRequests.length === 0) return 0;

  const reviewTimes = mergeRequests.map((mr) => mr.reviewDurationSeconds / 3600); // Convert to hours

  if (metric === 'median') {
    const sorted = [...reviewTimes].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  }

  // Default to average
  return reviewTimes.reduce((acc, time) => acc + time, 0) / reviewTimes.length;
}
