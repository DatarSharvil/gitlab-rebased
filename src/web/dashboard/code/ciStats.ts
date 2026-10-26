import { percentageOf } from '../../figures/percentage';
import { sumBy } from '../../figures/sums';

export interface PipelineRecord {
  pipelineCount: number | null;
  pipelineDuration: number | null;
  jobCount: number | null;
  failedJobCount: number | null;
  pipelineStatusCounts: { status: string; count: number }[] | null;
}

export const ciTotals = (mergeRequests: PipelineRecord[]) => {
  const totalPipelines = mergeRequests.reduce((acc, mr) => acc + (mr.pipelineCount ?? 0), 0);
  const totalPipelineDurationSeconds = mergeRequests.reduce((acc, mr) => acc + (mr.pipelineDuration ?? 0), 0);
  const totalJobs = mergeRequests.reduce((acc, mr) => acc + (mr.jobCount ?? 0), 0);
  const totalFailedJobs = mergeRequests.reduce((acc, mr) => acc + (mr.failedJobCount ?? 0), 0);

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
