import { describe, expect, it } from 'vitest';
import { carried, publishedCorpus as corpus } from '../node/testing/corpus';
import { ciTotals, projectFilterOptions } from './ciStats';
import { ciSources } from './codeSources';
import { itemised, population } from './population';

describe('ciTotals', () => {
  const record = (over: Partial<Parameters<typeof ciTotals>[0][number]> = {}) => ({
    pipelineCount: 0,
    jobCount: 0,
    pipelineDuration: 0,
    jobDuration: 0,
    jobStatusCounts: [],
    ...over,
  });

  it('sums the pipelines and jobs of every record it is given', () => {
    const totals = ciTotals([
      record({ pipelineCount: 2, jobCount: 5, pipelineDuration: 60, jobDuration: 30 }),
      record({ pipelineCount: 3, jobCount: 1, pipelineDuration: 40, jobDuration: 10 }),
    ]);

    expect(totals.totalPipelines).toBe(5);
    expect(totals.totalJobs).toBe(6);
    expect(totals.totalPipelineDurationSeconds).toBe(100);
  });

  it('averages each duration over the count it belongs to', () => {
    const totals = ciTotals([record({ pipelineCount: 2, jobCount: 4, pipelineDuration: 60, jobDuration: 40 })]);

    expect(totals.averagePipelineDuration).toBe(30);
    expect(totals.averageJobDuration).toBe(10);
  });

  // Dividing by a count of zero would put NaN in the panel where a figure goes.
  it('reports no average for a run with no pipelines and no jobs', () => {
    expect(ciTotals([])).toMatchObject({ averagePipelineDuration: 0, averageJobDuration: 0, successRate: '0' });
  });

  it('adds up each job status across the records', () => {
    const totals = ciTotals([
      record({ jobCount: 3, jobStatusCounts: [{ status: 'success', count: 2 }, { status: 'failed', count: 1 }] }), // prettier-ignore
      record({ jobCount: 1, jobStatusCounts: [{ status: 'success', count: 1 }] }),
    ]);

    expect(totals.jobStatusCounts).toEqual({ success: 3, failed: 1 });
    expect(totals.successRate).toBe('75.0');
  });

  // A thousand hours rather than one: `carKm` is rounded to two decimals, and at one hour the
  // rounding is the whole figure.
  it('scales the environmental figures off the time spent in jobs', () => {
    const doubled = ciTotals([record({ jobDuration: 7_200_000 })]);
    const single = ciTotals([record({ jobDuration: 3_600_000 })]);

    expect(doubled.kgCO2).toBeCloseTo(single.kgCO2 * 2);
    expect(Number(doubled.carKm)).toBeCloseTo(Number(single.carKm) * 2);
  });

  // A phone is not partly charged, so the figure is floored rather than doubling exactly.
  it('counts whole smartphone charges', () => {
    const charges = ciTotals([record({ jobDuration: 3_600_000 })]).smartphoneCharges;

    expect(charges).toBe(Math.floor(charges));
    expect(charges).toBeGreaterThan(0);
  });
});

describe('projectFilterOptions', () => {
  it('offers every path once, with `all` sorted among them', () => {
    expect(projectFilterOptions([{ projectFullPath: 'z/one' }], [{ projectFullPath: 'a/two' }, { projectFullPath: 'z/one' }])).toEqual(['a/two', 'all', 'z/one']); // prettier-ignore
  });

  it('offers `all` alone when no record names a project', () => {
    expect(projectFilterOptions()).toEqual(['all']);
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

    expect(carried(itemised(authoredMRs))).toEqual(['jobCount', 'jobDuration', 'jobStatusCounts', 'pipelineCount', 'pipelineDuration', 'projectFullPath']); // prettier-ignore
    expect(carried(authoredMRs.privateMergeRequests)).toEqual(['jobCount', 'jobDuration', 'jobStatusCounts', 'pipelineCount', 'pipelineDuration']); // prettier-ignore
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
