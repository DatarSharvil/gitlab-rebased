import { describe, expect, it } from 'vitest';
import { withinBound } from '../testing/connections';
import type { MergeRequest, MRPipeline } from './merge_request_fetch';
import { getMergeRequestStatistics } from './merge_request_statistics';

const pipeline = (status: string, duration: number | null, totalJobs = 0, failedJobsCount = 0): MRPipeline => ({
  duration,
  status,
  totalJobs,
  failedJobsCount,
});

// Whole rather than cast: a cast would let the one shape this suite pins through unchecked.
const mergeRequestWith = (pipelines: MRPipeline[]): MergeRequest => ({
  id: 'gid://gitlab/MergeRequest/100',
  iid: '1',
  title: 'An ordinary merge request title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/merge_requests/1',
  createdAt: '2026-03-01T00:00:00Z',
  mergedAt: '2026-03-02T00:00:00Z',
  commitCount: 0,
  diffStats: [],
  project: {
    id: 'gid://gitlab/Project/1',
    name: 'Open Project',
    fullPath: 'open-group/open-project',
    visibility: 'public',
  },
  author: { username: 'author' },
  reviewers: withinBound([]),
  pipelines: { nodes: pipelines },
});

describe('the pipeline aggregates', () => {
  it('counts the pipelines and totals their duration', () => {
    const { aggregate } = getMergeRequestStatistics(
      mergeRequestWith([pipeline('SUCCESS', 60), pipeline('FAILED', 90)]),
    );

    expect(aggregate.pipelineCount).toBe(2);
    expect(aggregate.pipelineDuration).toBe(150);
  });

  it('counts one pipeline per status', () => {
    const { aggregate } = getMergeRequestStatistics(
      mergeRequestWith([pipeline('SUCCESS', 1), pipeline('SUCCESS', 2), pipeline('FAILED', 3)]),
    );

    expect(aggregate.pipelineStatusCounts).toEqual([
      { status: 'SUCCESS', count: 2 },
      { status: 'FAILED', count: 1 },
    ]);
  });

  /** A status the site has no colour for still has to reach the page as a row. */
  it('keeps a status the site knows nothing about', () => {
    const { aggregate } = getMergeRequestStatistics(mergeRequestWith([pipeline('WAITING_FOR_RESOURCE', 0)]));

    expect(aggregate.pipelineStatusCounts).toEqual([{ status: 'WAITING_FOR_RESOURCE', count: 1 }]);
  });

  /** A pipeline still running reports no duration — 7 of 525 on the recording — and it still ran. */
  it('counts a pipeline that reports no duration, and adds nothing for it', () => {
    const { aggregate } = getMergeRequestStatistics(
      mergeRequestWith([pipeline('RUNNING', null), pipeline('SUCCESS', 60)]),
    );

    expect(aggregate.pipelineCount).toBe(2);
    expect(aggregate.pipelineDuration).toBe(60);
    expect(aggregate.pipelineStatusCounts).toContainEqual({ status: 'RUNNING', count: 1 });
  });

  /** The pipeline's own totals, about 2% above a walk over its jobs: the trigger and bridge jobs REST leaves out. */
  it('totals the jobs and the failures the pipelines report', () => {
    const { aggregate } = getMergeRequestStatistics(
      mergeRequestWith([pipeline('SUCCESS', 60, 12, 0), pipeline('FAILED', 90, 30, 4)]),
    );

    expect(aggregate.jobCount).toBe(42);
    expect(aggregate.failedJobCount).toBe(4);
  });

  // An `@include(if: false)` leaves the connection off the answer: nothing to count, not a run to fail.
  it('counts nothing for a merge request whose pipelines were never asked for', () => {
    const { aggregate } = getMergeRequestStatistics({ ...mergeRequestWith([]), pipelines: undefined });

    expect(aggregate.pipelineCount).toBe(0);
    expect(aggregate.pipelineDuration).toBe(0);
    expect(aggregate.pipelineStatusCounts).toEqual([]);
    expect(aggregate.jobCount).toBe(0);
    expect(aggregate.failedJobCount).toBe(0);
  });
});
