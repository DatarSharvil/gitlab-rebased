import { describe, expect, it } from 'vitest';
import { ciTotals } from './ciStats';

describe('ciTotals', () => {
  const record = (over: Partial<Parameters<typeof ciTotals>[0][number]> = {}) => ({
    pipelineCount: 0,
    pipelineDuration: 0,
    jobCount: 0,
    failedJobCount: 0,
    pipelineStatusCounts: [],
    ...over,
  });

  it('sums the pipelines of every record it is given', () => {
    const totals = ciTotals([
      record({ pipelineCount: 2, pipelineDuration: 60 }),
      record({ pipelineCount: 3, pipelineDuration: 40 }),
    ]);

    expect(totals.totalPipelines).toBe(5);
    expect(totals.totalPipelineDurationSeconds).toBe(100);
  });

  it('sums the jobs and the failures of every record it is given', () => {
    const totals = ciTotals([record({ jobCount: 12, failedJobCount: 1 }), record({ jobCount: 30, failedJobCount: 3 })]);

    expect(totals.totalJobs).toBe(42);
    expect(totals.totalFailedJobs).toBe(4);
  });

  it('averages the duration over the pipelines it belongs to', () => {
    expect(ciTotals([record({ pipelineCount: 2, pipelineDuration: 60 })]).averagePipelineDuration).toBe(30);
  });

  it('reports no average for a run with no pipelines', () => {
    expect(ciTotals([])).toMatchObject({ averagePipelineDuration: 0, successRate: 0 });
  });

  it('adds up each pipeline status across the records', () => {
    const totals = ciTotals([
      record({ pipelineCount: 3, pipelineStatusCounts: [{ status: 'SUCCESS', count: 2 }, { status: 'FAILED', count: 1 }] }), // biome-ignore format: the statuses read as a table
      record({ pipelineCount: 1, pipelineStatusCounts: [{ status: 'SUCCESS', count: 1 }] }),
    ]);

    expect(totals.pipelineStatusCounts).toEqual({ SUCCESS: 3, FAILED: 1 });
    expect(totals.successRate).toBe(75);
  });

  it('counts a record whose pipelines were not read as unread, adding nothing for it', () => {
    const unread = record({ pipelineCount: null, pipelineDuration: null, pipelineStatusCounts: null });
    const totals = ciTotals([record({ pipelineCount: 2, pipelineDuration: 60 }), unread]);

    expect(totals).toMatchObject({ totalPipelines: 2, totalPipelineDurationSeconds: 60, unread: 1 });
  });

  it('rates success against the pipelines counted, not the statuses named', () => {
    const totals = ciTotals([record({ pipelineCount: 4, pipelineStatusCounts: [{ status: 'SUCCESS', count: 1 }] })]);

    expect(totals.successRate).toBe(25);
  });
});
