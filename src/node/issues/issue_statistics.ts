import { z } from 'zod';
import type { Issue } from './issue_fetch';

export const issueAggregateStatisticsSchema = z.object({
  commentCount: z.number(),
});

export const issueItemisedStatisticsSchema = z.object({
  commentCounts: z.array(
    z
      .object({
        author: z.string(),
        numberOfComments: z.number(),
      })
      .strict(),
  ),
});

export interface IssueStatistics {
  aggregate: z.infer<typeof issueAggregateStatisticsSchema>;
  itemised: z.infer<typeof issueItemisedStatisticsSchema>;
}

export function getIssueStatistics(issue: Issue): IssueStatistics {
  const comments = (issue.notes?.nodes ?? []).filter((note) => !note.internal);

  const unknownUser = 'unknown';
  const userCommentCountMap = new Map<string, number>();

  for (const comment of comments) {
    const username = comment.author?.username ?? unknownUser;
    userCommentCountMap.set(username, (userCommentCountMap.get(username) || 0) + 1);
  }

  return {
    aggregate: {
      commentCount: comments.length,
    },
    itemised: {
      commentCounts: Array.from(userCommentCountMap.entries()).map(([username, count]) => ({
        author: username,
        numberOfComments: count,
      })),
    },
  };
}
