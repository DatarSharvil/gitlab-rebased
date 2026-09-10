/**
 * The CI/CD panel's figures, lifted out of the island so a test can reach them: no island is
 * mounted by any suite, so a narrowing that dropped a field the fold reads would be caught by
 * nothing otherwise.
 */

/** The pipeline and job aggregates one merge request contributes. A private record carries them all. */
export interface PipelineRecord {
  pipelineCount: number;
  jobCount: number;
  pipelineDuration: number;
  jobDuration: number;
  jobStatusCounts: { status: string; count: number }[];
}

/** The project a merge request is filtered by. A private record has no path, so this is itemised. */
export interface ProjectPathRecord {
  projectFullPath: string;
}

/**
 * The paths the project filter offers, `all` among them rather than ahead of them, because the
 * list is sorted as one and that is where the reader has always found it.
 */
export const projectFilterOptions = (...families: ProjectPathRecord[][]): string[] =>
  [...new Set(['all', ...families.flat().map((record) => record.projectFullPath)])].sort();

// Estimate CO2 emissions using numbers from:
// 1. https://www.green-coding.io/case-studies/carbon-cost-of-testing-pipelines/
// 2. https://cloud.google.com/sustainability/region-carbon#data > us-east1
const KWH_PER_COMPUTE_HOUR = 3.57 / 1000;
/** kWh per full smartphone charge. */
const KWH_PER_CHARGE = 0.019;
/** EPA: 3.93 × 10⁻⁴ metric tons CO₂e per mile for gas vehicles. */
const CO2_PER_MILE = 0.000393;
/** EPA: 3.94 × 10⁻⁴ metric tons CO₂ per kWh of electricity used. */
const CO2_PER_KWH = 0.000394;
const KM_PER_MILE = 1.60934;
/** gCO₂ per kWh, from the Green Coding study above. */
const GRAMS_CO2_PER_KWH = 442.1738473;

export const ciTotals = (mergeRequests: PipelineRecord[]) => {
  const totalPipelines = mergeRequests.reduce((acc, mr) => acc + mr.pipelineCount, 0);
  const totalJobs = mergeRequests.reduce((acc, mr) => acc + mr.jobCount, 0);
  const totalPipelineDurationSeconds = mergeRequests.reduce((acc, mr) => acc + mr.pipelineDuration, 0);
  const totalJobDurationSeconds = mergeRequests.reduce((acc, mr) => acc + mr.jobDuration, 0);

  const jobStatusCounts = mergeRequests.reduce(
    (acc, mr) => {
      for (const { status, count } of mr.jobStatusCounts) {
        acc[status] = (acc[status] || 0) + count;
      }
      return acc;
    },
    {} as Record<string, number>,
  );

  const successRate = jobStatusCounts.success ? ((jobStatusCounts.success / totalJobs) * 100).toFixed(1) : '0';

  const estimatedKwhUsed = (totalJobDurationSeconds / 3600) * KWH_PER_COMPUTE_HOUR;

  return {
    totalPipelines,
    totalJobs,
    totalPipelineDurationSeconds,
    successRate,
    jobStatusCounts,
    averagePipelineDuration: totalPipelines ? totalPipelineDurationSeconds / totalPipelines : 0,
    averageJobDuration: totalJobs ? totalJobDurationSeconds / totalJobs : 0,
    // Whole charges: a phone is not partly charged.
    smartphoneCharges: Math.floor(estimatedKwhUsed / KWH_PER_CHARGE),
    carKm: (((estimatedKwhUsed * CO2_PER_KWH) / CO2_PER_MILE) * KM_PER_MILE).toFixed(2),
    kgCO2: (estimatedKwhUsed * GRAMS_CO2_PER_KWH) / 1000,
  };
};
