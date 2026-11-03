import { percentageOf } from '../../figures/percentage';
import { sum, sumBy } from '../../figures/sums';

export interface PipelineRecord {
  pipelineCount: number | null;
  pipelineDuration: number | null;
  jobCount: number | null;
  failedJobCount: number | null;
  pipelineStatusCounts: { status: string; count: number }[] | null;
}

export const ciTotals = (mergeRequests: PipelineRecord[]) => {
  const totalPipelines = sum(mergeRequests.map((mr) => mr.pipelineCount ?? 0));
  const totalPipelineDurationSeconds = sum(mergeRequests.map((mr) => mr.pipelineDuration ?? 0));
  const totalJobs = sum(mergeRequests.map((mr) => mr.jobCount ?? 0));
  const totalFailedJobs = sum(mergeRequests.map((mr) => mr.failedJobCount ?? 0));

  const pipelineStatusCounts = Object.fromEntries(
    sumBy(
      mergeRequests.flatMap((mr) => mr.pipelineStatusCounts ?? []),
      ({ status }) => status,
      ({ count }) => count,
    ),
  );

  return {
    totalPipelines,
    totalPipelineDurationSeconds,
    totalJobs,
    totalFailedJobs,
    successRate: percentageOf(pipelineStatusCounts.SUCCESS ?? 0, totalPipelines),
    pipelineStatusCounts,
    averagePipelineDuration: totalPipelines ? totalPipelineDurationSeconds / totalPipelines : 0,
    unread: mergeRequests.filter((mr) => mr.pipelineCount === null).length,
  };
};
