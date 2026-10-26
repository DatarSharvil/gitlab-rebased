import { z } from 'zod';
import { A_FIELD, count, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { extensionOf } from '~/shared/fileExtension';
import { spanSeconds } from '~/shared/recordSpan';
import type { MergeRequest, MRPipeline } from './merge_request_fetch';

export const mergeRequestAggregateStatisticsSchema = z.object({
  mergeDurationSeconds: z.number().nullable(),
  totalLinesAdded: count,
  totalLinesDeleted: count,
  commitCount: count,
  pipelineCount: count.nullable(),
  pipelineDuration: z.number().nullable(),
  jobCount: count.nullable(),
  failedJobCount: count.nullable(),
  pipelineStatusCounts: listOf(
    z
      .object({
        status: text(A_FIELD),
        count: count,
      })
      .strict(),
  ).nullable(),
});

export const mergeRequestItemisedStatisticsSchema = z.object({
  fileTypeCounts: listOf(
    z
      .object({
        extension: text(UNBOUNDED_TEXT),
        count: count,
      })
      .strict(),
  ),
  commentCounts: listOf(
    z
      .object({
        author: text(A_FIELD),
        numberOfComments: count,
      })
      .strict(),
  ),
  commitCounts: listOf(
    z
      .object({
        author: text(A_FIELD),
        numberOfCommits: count,
      })
      .strict(),
  ),
});

export interface MergeRequestStatistics {
  aggregate: z.infer<typeof mergeRequestAggregateStatisticsSchema>;
  itemised: z.infer<typeof mergeRequestItemisedStatisticsSchema>;
}

const UNREAD_PIPELINES = {
  pipelineCount: null,
  pipelineDuration: null,
  jobCount: null,
  failedJobCount: null,
  pipelineStatusCounts: null,
};

const pipelineAggregates = (pipelines: MRPipeline[]) => {
  const statusCounts = new Map<string, number>();
  for (const { status } of pipelines) statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);

  return {
    pipelineCount: pipelines.length,
    pipelineDuration: pipelines.reduce((total, { duration }) => total + (duration ?? 0), 0),
    jobCount: pipelines.reduce((total, { totalJobs }) => total + totalJobs, 0),
    failedJobCount: pipelines.reduce((total, { failedJobsCount }) => total + failedJobsCount, 0),
    pipelineStatusCounts: Array.from(statusCounts, ([status, count]) => ({ status, count })),
  };
};

export function getMergeRequestStatistics(mr: MergeRequest): MergeRequestStatistics {
  const { diffStats } = mr;
  const unknownUser = 'unknown';

  const comments = (mr.notes?.nodes ?? []).filter((note) => !note.internal);

  const userCommentCountMap = new Map<string, number>();
  for (const comment of comments) {
    const username = comment.author?.username ?? unknownUser;
    userCommentCountMap.set(username, (userCommentCountMap.get(username) || 0) + 1);
  }

  const userCommitCountMap = new Map<string, number>();
  if (mr.commits) {
    for (const commit of mr.commits.nodes) {
      const username = commit.author?.username ?? unknownUser;
      userCommitCountMap.set(username, (userCommitCountMap.get(username) || 0) + 1);
    }
  }

  let totalLinesAdded = 0;
  let totalLinesDeleted = 0;
  const fileCountsMap = new Map<string, number>();
  for (const diffStat of diffStats) {
    const { path, additions, deletions } = diffStat;
    const extension = extensionOf(path);
    fileCountsMap.set(extension, (fileCountsMap.get(extension) || 0) + 1);
    totalLinesAdded += additions;
    totalLinesDeleted += deletions;
  }

  return {
    aggregate: {
      mergeDurationSeconds: spanSeconds(mr.createdAt, mr.mergedAt),
      totalLinesAdded,
      totalLinesDeleted,
      // A merge request GitLab holds no diff for has no commits to count: a zero, not a run to fail.
      commitCount: mr.commitCount ?? 0,
      ...(mr.pipelines ? pipelineAggregates(mr.pipelines.nodes) : UNREAD_PIPELINES),
    },
    itemised: {
      fileTypeCounts: Array.from(fileCountsMap.entries()).map(([extension, count]) => ({
        extension,
        count,
      })),
      commentCounts: Array.from(userCommentCountMap.entries()).map(([username, count]) => ({
        author: username,
        numberOfComments: count,
      })),
      commitCounts: Array.from(userCommitCountMap.entries()).map(([username, count]) => ({
        author: username,
        numberOfCommits: count,
      })),
    },
  };
}
