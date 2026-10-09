import { describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { publicCorpus } from '~/cli/published_data_double';
import type { PublishedFile } from '~/cli/published_files';
import { ISSUE_BATCH } from '~/cli/run/batching';
import { requestsForAGraph } from './estimating';

type MergeRequestFile = Extract<PublishedFile, `${string}_merge_requests`>;

const issuesIn = (projectFullPath: string, count: number) => Array.from({ length: count }, () => ({ projectFullPath }));

const mergeRequests = (...mrIds: string[]) => mrIds.map((mrId) => ({ mrId }));

const NO_MERGE_REQUEST = { publicMergeRequests: [], privateMergeRequests: [] };

const holding = (
  issues: { publicIssues?: object[]; privateIssues?: object[] },
  byFile: Partial<Record<MergeRequestFile, { publicMergeRequests?: object[]; privateMergeRequests?: object[] }>> = {},
): PublishedData =>
  ({
    ...publicCorpus,
    issues: { publicIssues: [], privateIssues: [], ...issues },
    assigned_merge_requests: { ...NO_MERGE_REQUEST, ...byFile.assigned_merge_requests },
    reviewed_merge_requests: { ...NO_MERGE_REQUEST, ...byFile.reviewed_merge_requests },
    authored_merge_requests: { ...NO_MERGE_REQUEST, ...byFile.authored_merge_requests },
  }) as unknown as PublishedData;

describe('the requests a graph is estimated to take', () => {
  it('are none for a report of no public issue and no public merge request, whatever private work it holds', () => {
    const privately = holding(
      { privateIssues: issuesIn('group/one', 3) },
      { authored_merge_requests: { privateMergeRequests: mergeRequests('1', '2') } },
    );

    expect(requestsForAGraph(privately)).toBe(0);
  });

  it('are one a public merge request, however many of its lists it is in', () => {
    const held = holding(
      {},
      {
        assigned_merge_requests: { publicMergeRequests: mergeRequests('1', '2') },
        reviewed_merge_requests: { publicMergeRequests: mergeRequests('2') },
        authored_merge_requests: { publicMergeRequests: mergeRequests('1', '3') },
      },
    );

    expect(requestsForAGraph(held)).toBe(3);
  });

  it('are one a public issue, and one a batch of each project’s', () => {
    const issues = ISSUE_BATCH + 2;
    const batches = 2 + 1;

    expect(requestsForAGraph(holding({ publicIssues: [...issuesIn('group/one', ISSUE_BATCH + 1), ...issuesIn('group/two', 1)] }))).toBe(issues + batches); // biome-ignore format: one assertion a line
  });
});
