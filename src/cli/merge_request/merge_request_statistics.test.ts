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

// Whole rather than cast: the fold reads a nullable duration off these, and a cast would let the
// one shape this suite exists to pin through without the compiler seeing it.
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

/** What the CI panel is folded from, all of it off the pipelines the activity query carries. */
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

  /**
   * The enum as GitLab spells it. A status the site has no colour for still has to reach the page
   * as a row, so nothing here filters on the ones it recognises.
   */
  it('keeps a status the site knows nothing about', () => {
    const { aggregate } = getMergeRequestStatistics(mergeRequestWith([pipeline('WAITING_FOR_RESOURCE', 0)]));

    expect(aggregate.pipelineStatusCounts).toEqual([{ status: 'WAITING_FOR_RESOURCE', count: 1 }]);
  });

  /**
   * A pipeline that has not finished reports no duration — 7 of the 525 on the recording — and it
   * still ran, so it counts and its status shows. Adding `null` to a running total is how it used
   * to reach the page as a zero anyway, with a type that said it could not happen.
   */
  it('counts a pipeline that reports no duration, and adds nothing for it', () => {
    const { aggregate } = getMergeRequestStatistics(
      mergeRequestWith([pipeline('RUNNING', null), pipeline('SUCCESS', 60)]),
    );

    expect(aggregate.pipelineCount).toBe(2);
    expect(aggregate.pipelineDuration).toBe(60);
    expect(aggregate.pipelineStatusCounts).toContainEqual({ status: 'RUNNING', count: 1 });
  });

  /**
   * The pipeline's own totals, rather than a walk over its jobs. Measured against that walk on 176
   * recorded pipelines: `totalJobs` matched on 137 and was never short, and `failedJobsCount` on
   * 172. Both run about 2% high, which is the trigger and bridge jobs REST leaves out.
   */
  it('totals the jobs and the failures the pipelines report', () => {
    const { aggregate } = getMergeRequestStatistics(
      mergeRequestWith([pipeline('SUCCESS', 60, 12, 0), pipeline('FAILED', 90, 30, 4)]),
    );

    expect(aggregate.jobCount).toBe(42);
    expect(aggregate.failedJobCount).toBe(4);
  });

  // An `@include(if: false)` leaves the connection off the answer entirely, which is a merge
  // request with nothing to count rather than a run to fail.
  it('counts nothing for a merge request whose pipelines were never asked for', () => {
    const { aggregate } = getMergeRequestStatistics({ ...mergeRequestWith([]), pipelines: undefined });

    expect(aggregate.pipelineCount).toBe(0);
    expect(aggregate.pipelineDuration).toBe(0);
    expect(aggregate.pipelineStatusCounts).toEqual([]);
    expect(aggregate.jobCount).toBe(0);
    expect(aggregate.failedJobCount).toBe(0);
  });
});
