import { percentageOf } from '../figures/percentage';

/** The CI/CD panel's figures. */

/** The pipeline aggregates one merge request contributes. A private record carries them all. */
export interface PipelineRecord {
  pipelineCount: number;
  pipelineDuration: number;
  jobCount: number;
  failedJobCount: number;
  /** `PipelineStatusEnum` as GitLab spells it, so `SUCCESS` rather than `success`. */
  pipelineStatusCounts: { status: string; count: number }[];
}

export const ciTotals = (mergeRequests: PipelineRecord[]) => {
  const totalPipelines = mergeRequests.reduce((acc, mr) => acc + mr.pipelineCount, 0);
  const totalPipelineDurationSeconds = mergeRequests.reduce((acc, mr) => acc + mr.pipelineDuration, 0);
  const totalJobs = mergeRequests.reduce((acc, mr) => acc + mr.jobCount, 0);
  const totalFailedJobs = mergeRequests.reduce((acc, mr) => acc + mr.failedJobCount, 0);

  const pipelineStatusCounts = mergeRequests.reduce(
    (acc, mr) => {
      for (const { status, count } of mr.pipelineStatusCounts) {
        acc[status] = (acc[status] || 0) + count;
      }
      return acc;
    },
    {} as Record<string, number>,
  );

  return {
    totalPipelines,
    totalPipelineDurationSeconds,
    totalJobs,
    totalFailedJobs,
    // Over every pipeline counted, not over the statuses named: one that is still running, or was
    // skipped, did not pass, and leaving it out would rate a run against only its finished half.
    successRate: percentageOf(pipelineStatusCounts.SUCCESS ?? 0, totalPipelines),
    pipelineStatusCounts,
    averagePipelineDuration: totalPipelines ? totalPipelineDurationSeconds / totalPipelines : 0,
  };
};
