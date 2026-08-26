import { z } from "zod";
import type { Issue } from "./issue_fetch";

export const issueStatisticsSchema = z.object({
    commentCounts: z.array(
        z.object({
            author: z.string(),
            numberOfComments: z.number(),
        }),
    ),
});

export function getIssueStatistics(issue: Issue): z.infer<typeof issueStatisticsSchema> {
    const comments = issue.notes?.nodes ?? [];

    const unknownUser = "unknown";
    const userCommentCountMap = new Map<string, number>();

    for (const comment of comments) {
        const username = comment.author?.username ?? unknownUser;
        userCommentCountMap.set(username, (userCommentCountMap.get(username) || 0) + 1);
    }

    return {
        commentCounts: Array.from(userCommentCountMap.entries()).map(([username, count]) => ({
            author: username,
            numberOfComments: count,
        })),
    };
}
