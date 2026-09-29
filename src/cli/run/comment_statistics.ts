import { z } from 'zod';
import { A_FIELD, count, listOf, text } from '~/shared/bounds';

export const commentAggregateStatisticsSchema = z.object({
  commentCount: count,
});

export const commentItemisedStatisticsSchema = z.object({
  commentCounts: listOf(
    z
      .object({
        author: text(A_FIELD),
        numberOfComments: count,
      })
      .strict(),
  ),
});

interface Comment {
  internal: boolean;
  author?: { username: string };
}

export const commentStatistics = (
  notes: readonly Comment[] = [],
): {
  aggregate: z.infer<typeof commentAggregateStatisticsSchema>;
  itemised: z.infer<typeof commentItemisedStatisticsSchema>;
} => {
  const comments = notes.filter((note) => !note.internal);

  const userCommentCountMap = new Map<string, number>();
  for (const comment of comments) {
    const username = comment.author?.username ?? 'unknown';
    userCommentCountMap.set(username, (userCommentCountMap.get(username) || 0) + 1);
  }

  return {
    aggregate: {
      commentCount: comments.length,
    },
    itemised: {
      commentCounts: Array.from(userCommentCountMap.entries()).map(([author, count]) => ({
        author,
        numberOfComments: count,
      })),
    },
  };
};
