import { extname } from "node:path";
import { z } from "zod";
import type { MergeRequest } from "./merge_request_fetch";

export const mergeRequestStatisticsSchema = z.object({
    reviewDurationSeconds: z.number(),
    totalLinesAdded: z.number(),
    totalLinesDeleted: z.number(),
    fileTypeCounts: z.array(
        z.object({
            extension: z.string(),
            count: z.number(),
        }),
    ),
    commentCounts: z.array(
        z.object({
            author: z.string(),
            numberOfComments: z.number(),
        }),
    ),
    commitCounts: z.array(
        z.object({
            author: z.string(),
            numberOfCommits: z.number(),
        }),
    ),
    pipelineCount: z.number(),
    jobCount: z.number(),
    pipelineDuration: z.number(),
    pipelineCoverage: z.number(),
    jobDuration: z.number(),
    jobStatusCounts: z.array(
        z.object({
            status: z.string(),
            count: z.number(),
        }),
    ),
});

export function getMergeRequestStatistics(mr: MergeRequest): z.infer<typeof mergeRequestStatisticsSchema> {
    const { diffStats } = mr;
    const unknownUser = "unknown";

    const userCommentCountMap = new Map<string, number>();
    if (mr.notes) {
        for (const comment of mr.notes.nodes) {
            const username = comment.author?.username ?? unknownUser;
            userCommentCountMap.set(
                username ?? unknownUser,
                (userCommentCountMap.get(username ?? unknownUser) || 0) + 1,
            );
        }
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
        const extension = extname(path);
        fileCountsMap.set(extension, (fileCountsMap.get(extension) || 0) + 1);
        totalLinesAdded += additions;
        totalLinesDeleted += deletions;
    }

    let pipelineCount = 0;
    let pipelineDuration = 0;
    let pipelineCoverage = 0;
    let jobCount = 0;
    let jobDuration = 0;
    const jobStatusCounts = new Map<string, number>();

    if (mr.pipelines) {
        for (const pipeline of mr.pipelines.nodes) {
            pipelineCount++;
            pipelineDuration += pipeline.duration;
            pipelineCoverage += pipeline.coverage;
            for (const job of pipeline.jobs.nodes) {
                jobCount++;
                jobDuration += job.duration;
                jobStatusCounts.set(job.status, (jobStatusCounts.get(job.status) || 0) + 1);
            }
        }
    }

    return {
        reviewDurationSeconds: mr.mergedAt
            ? Math.round((new Date(mr.mergedAt).getTime() - new Date(mr.createdAt).getTime()) / 1000)
            : 0,
        totalLinesAdded,
        totalLinesDeleted,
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
        pipelineCount,
        pipelineDuration,
        pipelineCoverage: pipelineCount > 0 ? pipelineCoverage / pipelineCount : 0,
        jobCount,
        jobDuration,
        jobStatusCounts: Array.from(jobStatusCounts.entries()).map(([status, count]) => ({
            status,
            count,
        })),
    };
}
