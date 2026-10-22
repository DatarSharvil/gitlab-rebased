import { percentageOf } from '../../figures/percentage';
import { sumBy } from '../../figures/sums';

export interface PipelineRecord {
  pipelineCount: number;
  pipelineDuration: number;
  jobCount: number;
  failedJobCount: number;
  pipelineStatusCounts: { status: string; count: number }[];
}

export const ciTotals = (mergeRequests: PipelineRecord[]) => {
  const totalPipelines = mergeRequests.reduce((acc, mr) => acc + mr.pipelineCount, 0);
  const totalPipelineDurationSeconds = mergeRequests.reduce((acc, mr) => acc + mr.pipelineDuration, 0);
  const totalJobs = mergeRequests.reduce((acc, mr) => acc + mr.jobCount, 0);
  const totalFailedJobs = mergeRequests.reduce((acc, mr) => acc + mr.failedJobCount, 0);

  const pipelineStatusCounts = Object.fromEntries(
    sumBy(
      mergeRequests.flatMap((mr) => mr.pipelineStatusCounts),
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
  };
};
