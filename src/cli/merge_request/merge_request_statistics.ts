import { z } from 'zod';
import { extensionOf } from '~/shared/fileExtension';
import { spanSeconds } from '~/shared/recordSpan';
import type { MergeRequest } from './merge_request_fetch';

export const mergeRequestAggregateStatisticsSchema = z.object({
  /** The whole span from opening to merge, or `null` where `recordSpan` says there is none. */
  mergeDurationSeconds: z.number().nullable(),
  totalLinesAdded: z.number(),
  totalLinesDeleted: z.number(),
  commitCount: z.number(),
  pipelineCount: z.number(),
  pipelineDuration: z.number(),
  jobCount: z.number(),
  failedJobCount: z.number(),
  /** `PipelineStatusEnum` as GitLab spells it, so the page displays a value nothing here reworded. */
  pipelineStatusCounts: z.array(
    z
      .object({
        status: z.string(),
        count: z.number(),
      })
      .strict(),
  ),
});

export const mergeRequestItemisedStatisticsSchema = z.object({
  fileTypeCounts: z.array(
    z
      .object({
        extension: z.string(),
        count: z.number(),
      })
      .strict(),
  ),
  commentCounts: z.array(
    z
      .object({
        author: z.string(),
        numberOfComments: z.number(),
      })
      .strict(),
  ),
  commitCounts: z.array(
    z
      .object({
        author: z.string(),
        numberOfCommits: z.number(),
      })
      .strict(),
  ),
});

export interface MergeRequestStatistics {
  aggregate: z.infer<typeof mergeRequestAggregateStatisticsSchema>;
  itemised: z.infer<typeof mergeRequestItemisedStatisticsSchema>;
}

export function getMergeRequestStatistics(mr: MergeRequest): MergeRequestStatistics {
  const { diffStats } = mr;
  const unknownUser = 'unknown';

  const comments = (mr.notes?.nodes ?? []).filter((note) => !note.internal);

  const userCommentCountMap = new Map<string, number>();
  for (const comment of comments) {
    const username = comment.author?.username ?? unknownUser;
    userCommentCountMap.set(username ?? unknownUser, (userCommentCountMap.get(username ?? unknownUser) || 0) + 1);
  }

  const userCommitCountMap = new Map<string, number>();
  if (mr.commits) {
    for (const commit of mr.commits.nodes) {
      const username = commit.author?.username ?? unknownUser;
      userCommitCountMap.set(username ?? unknownUser, (userCommitCountMap.get(username ?? unknownUser) || 0) + 1);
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

  let pipelineCount = 0;
  let pipelineDuration = 0;
  let jobCount = 0;
  let failedJobCount = 0;
  const pipelineStatusCounts = new Map<string, number>();

  if (mr.pipelines) {
    for (const pipeline of mr.pipelines.nodes) {
      pipelineCount++;
      pipelineDuration += pipeline.duration ?? 0;
      jobCount += pipeline.totalJobs;
      failedJobCount += pipeline.failedJobsCount;
      pipelineStatusCounts.set(pipeline.status, (pipelineStatusCounts.get(pipeline.status) || 0) + 1);
    }
  }

  return {
    aggregate: {
      mergeDurationSeconds: spanSeconds(mr.createdAt, mr.mergedAt),
      totalLinesAdded,
      totalLinesDeleted,
      // Nullable, as every `Int` on the type is. A merge request GitLab holds no diff for has no
      // commits to count, which is a zero rather than a run to fail.
      commitCount: mr.commitCount ?? 0,
      pipelineCount,
      pipelineDuration,
      jobCount,
      failedJobCount,
      pipelineStatusCounts: Array.from(pipelineStatusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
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
