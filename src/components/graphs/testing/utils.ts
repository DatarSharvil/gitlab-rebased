import type { z } from 'zod';
import type { epicsSchema } from '../../../node/epics/epics_etl';
import type { issuesSchema } from '../../../node/issues/issue_etl';
import type { mergeRequestsSchema } from '../../../node/merge_request/merge_request_etl';
import { PRIVATE_MILESTONE } from '../../../node/redaction';

type Epics = z.infer<typeof epicsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type MergeRequests = z.infer<typeof mergeRequestsSchema>;

function mockAggregateStatistics() {
  return {
    reviewDurationSeconds: 3600,
    commentCount: 1,
    commitCount: 1,
    pipelineCount: 1,
    pipelineDuration: 300,
    jobCount: 2,
    jobDuration: 600,
    jobStatusCounts: [{ status: 'success', count: 2 }],
  };
}

function mockItemisedStatistics() {
  return {
    fileTypeCounts: [{ extension: 'ts', count: 1 }],
    commentCounts: [{ author: 'mock-user', numberOfComments: 1 }],
    commitCounts: [{ author: 'mock-user', numberOfCommits: 1 }],
  };
}

export function generateMockMergeRequest(
  date: string,
  added: number,
  deleted: number,
  milestone?: string,
): MergeRequests['publicMergeRequests'][number] {
  return {
    ...mockAggregateStatistics(),
    ...mockItemisedStatistics(),
    mrType: 'Authored',
    mrId: `mock-${date}`,
    projectId: '1',
    private: false,
    createdAt: date,
    mergedAt: date,
    iid: '1',
    title: 'Mock MR',
    webUrl: 'https://gitlab.com/mock',
    projectName: 'Mock Project',
    projectFullPath: 'mock/project',
    authorUsername: 'mock-user',
    reviewerUsernames: [],
    totalLinesAdded: added,
    totalLinesDeleted: deleted,
    diffStats: [{ path: 'mock.ts', additions: added, deletions: deleted }],
    milestone,
    labels: ['feature'],
  };
}

export function generateMockPrivateMergeRequest(
  date: string,
  added: number,
  deleted: number,
  milestone: string | null = null,
): MergeRequests['privateMergeRequests'][number] {
  return {
    ...mockAggregateStatistics(),
    mrId: `mock-private-${date}`,
    projectId: '2',
    private: true,
    createdAt: date,
    mergedAt: date,
    totalLinesAdded: added,
    totalLinesDeleted: deleted,
    milestone: milestone ? PRIVATE_MILESTONE : null,
  };
}

export function generateMockEpic(createdAt: string): Epics['publicEpics'][number] {
  return {
    epicTypes: ['Authored'],
    id: Math.random().toString(),
    title: 'Mock Epic',
    webUrl: 'https://gitlab.com/group/epic',
    groupId: 'group-123',
    groupFullPath: 'group/subgroup',
    private: false,
    createdAt,
    closedAt: null,
    state: 'opened',
    confidential: false,
    authorUsername: 'mock-user',
    participantUsernames: ['user1', 'user2'],
    ancestors: [],
    labels: ['mock-label'],
    commentCount: 5,
    commentCounts: [
      {
        author: 'user1',
        numberOfComments: 5,
      },
    ],
  };
}

export function generateMockPrivateEpic(createdAt: string): Epics['privateEpics'][number] {
  return {
    epicTypes: ['Authored'],
    id: Math.random().toString(),
    groupId: 'group-123',
    private: true,
    createdAt,
    closedAt: null,
    state: 'opened',
    commentCount: 5,
  };
}

export function generateMockIssue(createdAt: string): Issues['publicIssues'][number] {
  return {
    issueTypes: ['Authored'],
    id: Math.random().toString(),
    iid: Math.random().toString(),
    title: 'Mock Issue',
    webUrl: 'https://gitlab.com/group/issue',
    projectId: 'project-123',
    projectName: 'Mock Project',
    projectFullPath: 'group/project',
    projectGroupFullPath: 'group/subgroup',
    private: false,
    createdAt,
    closedAt: null,
    confidential: false,
    weight: 2,
    state: 'opened',
    hasBlockingIssues: false,
    hasEpic: true,
    milestone: 'v1.0',
    authorUsername: 'mock-user',
    assigneeUsernames: ['user1', 'user2'],
    labels: ['mock-label'],
    epicId: 'epic-123',
    commentCount: 5,
    commentCounts: [
      {
        author: 'user1',
        numberOfComments: 5,
      },
    ],
  };
}

export function generateMockPrivateIssue(createdAt: string): Issues['privateIssues'][number] {
  return {
    issueTypes: ['Authored'],
    issueId: Math.random().toString(),
    projectId: 'project-123',
    private: true,
    createdAt,
    closedAt: null,
    weight: 2,
    state: 'opened',
    hasBlockingIssues: false,
    hasEpic: true,
    milestone: PRIVATE_MILESTONE,
    commentCount: 5,
  };
}
