/** The one field a review time is read off. A private record carries it: a duration is an aggregate. */
export interface ReviewedMergeRequest {
  reviewDurationSeconds: number;
}

export function calculateReviewTimeStats(mergeRequests: ReviewedMergeRequest[], metric: 'median' | 'average'): number {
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
