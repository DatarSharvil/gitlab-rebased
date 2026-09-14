import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { ciSources } from '../projections/codeSources';
import { itemised, population } from '../projections/population';
import { carried } from '../testing/carried';
import { ciTotals } from './ciStats';
import { projectFilterOptions } from './projectFilter';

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

  // Both off the pipeline's own totals, so they cost no walk over the jobs they count.
  it('sums the jobs and the failures of every record it is given', () => {
    const totals = ciTotals([record({ jobCount: 12, failedJobCount: 1 }), record({ jobCount: 30, failedJobCount: 3 })]);

    expect(totals.totalJobs).toBe(42);
    expect(totals.totalFailedJobs).toBe(4);
  });

  it('averages the duration over the pipelines it belongs to', () => {
    expect(ciTotals([record({ pipelineCount: 2, pipelineDuration: 60 })]).averagePipelineDuration).toBe(30);
  });

  // Dividing by a count of zero would put NaN in the panel where a figure goes.
  it('reports no average for a run with no pipelines', () => {
    expect(ciTotals([])).toMatchObject({ averagePipelineDuration: 0, successRate: 0 });
  });

  it('adds up each pipeline status across the records', () => {
    const totals = ciTotals([
      record({ pipelineCount: 3, pipelineStatusCounts: [{ status: 'SUCCESS', count: 2 }, { status: 'FAILED', count: 1 }] }), // prettier-ignore
      record({ pipelineCount: 1, pipelineStatusCounts: [{ status: 'SUCCESS', count: 1 }] }),
    ]);

    expect(totals.pipelineStatusCounts).toEqual({ SUCCESS: 3, FAILED: 1 });
    expect(totals.successRate).toBe(75);
  });

  // A pipeline still running, or skipped, did not pass: the denominator is every pipeline counted.
  it('rates success against the pipelines counted, not the statuses named', () => {
    const totals = ciTotals([record({ pipelineCount: 4, pipelineStatusCounts: [{ status: 'SUCCESS', count: 1 }] })]);

    expect(totals.successRate).toBe(25);
  });

  // A status with no colour on the panel still has a count, so nothing here drops one it cannot name.
  it('keeps a status the panel has no colour for', () => {
    const totals = ciTotals([
      record({ pipelineCount: 1, pipelineStatusCounts: [{ status: 'WAITING_FOR_RESOURCE', count: 1 }] }),
    ]);

    expect(totals.pipelineStatusCounts).toEqual({ WAITING_FOR_RESOURCE: 1 });
    expect(totals.successRate).toBe(0);
  });
});

// The projection is what the page publishes; the figures above are what the island reads off it.
describe('ciSources', () => {
  const FAMILIES = ['assigned_merge_requests', 'authored_merge_requests', 'reviewed_merge_requests'] as const;

  // The claims below are about reaching private records. On a corpus with none, they cost nothing.
  it('has private merge requests in every family, so counting them is a claim worth making', () => {
    for (const family of FAMILIES) {
      expect(corpus[family].privateMergeRequests.length).toBeGreaterThan(0);
    }
  });

  it('carries the pipeline aggregates on both buckets and the project path on the public one', () => {
    const { authoredMRs } = ciSources(corpus);

    expect(carried(itemised(authoredMRs))).toEqual(['failedJobCount', 'jobCount', 'pipelineCount', 'pipelineDuration', 'pipelineStatusCounts', 'projectFullPath']); // prettier-ignore
    expect(carried(authoredMRs.privateMergeRequests)).toEqual(['failedJobCount', 'jobCount', 'pipelineCount', 'pipelineDuration', 'pipelineStatusCounts']); // prettier-ignore
  });

  it('keeps every record of every family, public and private alike', () => {
    const sources = ciSources(corpus);

    for (const [family, projected] of [
      [corpus.assigned_merge_requests, sources.assignedMRs],
      [corpus.authored_merge_requests, sources.authoredMRs],
      [corpus.reviewed_merge_requests, sources.reviewedMRs],
    ] as const) {
      expect(population(projected)).toHaveLength(population(family).length);
      expect(itemised(projected)).toHaveLength(itemised(family).length);
      expect(itemised(projected).length).toBeLessThan(population(projected).length);
    }
  });

  it('leaves every figure unchanged, over the itemised bucket and over the whole population', () => {
    const sources = ciSources(corpus);

    expect(ciTotals(population(sources.authoredMRs))).toEqual(ciTotals(population(corpus.authored_merge_requests)));
    expect(ciTotals(itemised(sources.reviewedMRs))).toEqual(ciTotals(itemised(corpus.reviewed_merge_requests)));
  });

  it('leaves the project filter offering the same paths', () => {
    const sources = ciSources(corpus);

    expect(
      projectFilterOptions(itemised(sources.assignedMRs), itemised(sources.authoredMRs), itemised(sources.reviewedMRs)),
    ).toEqual(
      // prettier-ignore
      projectFilterOptions(itemised(corpus.assigned_merge_requests), itemised(corpus.authored_merge_requests), itemised(corpus.reviewed_merge_requests)), // prettier-ignore
    );
  });
});
