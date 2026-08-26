import PQueue from "p-queue";
import { z } from "zod";
import { getDayDateRanges, getMonthDateRanges } from "../dates";
import { ETLProcessor } from "../etl_processor";
import type { GroupInfoClient } from "../groups/group_info_client";
import { loggableRef } from "../logger";
import type { ProjectInfoClient } from "../projects/project_info_client";
import type {
    AdditionalMRInfo,
    AdditionalMRInfoResponse,
    GitLabMRs,
    MergeRequest,
    MergeRequestCommitsResponse,
    MergeRequestNotesResponse,
    MergeRequestPipelinesResponse,
    MRCommit,
    MRNote,
    MRPipeline,
} from "./merge_request_fetch";
import {
    additionalMRInfoQuery,
    mergeRequestCommitsQuery,
    mergeRequestNotesQuery,
    mergeRequestPipelinesQuery,
} from "./merge_request_fetch";
import { getMergeRequestStatistics, mergeRequestStatisticsSchema } from "./merge_request_statistics";

const basePropertiesSchema = z.object({
    mrType: z.union([z.literal("Reviewed"), z.literal("Authored"), z.literal("Assigned")]),
    mrId: z.string(),
    projectId: z.string(),
    private: z.boolean(),
    createdAt: z.string(),
    mergedAt: z.string().nullable().optional(),
    milestone: z.string().optional().nullable(),
});

export const publicMergeRequestSchema = basePropertiesSchema
    .extend({ ...mergeRequestStatisticsSchema.shape })
    .extend({
        private: z.literal(false),
        id: z.string(),
        iid: z.string(),
        title: z.string(),
        webUrl: z.string(),
        state: z.string(),
        projectName: z.string(),
        projectFullPath: z.string(),
        projectGroupId: z.string().optional().nullable(),
        projectGroupFullPath: z.string().optional().nullable(),
        projectId: z.string(),
        diffStats: z.array(
            z.object({
                additions: z.number(),
                deletions: z.number(),
                path: z.string(),
            }),
        ),
        authorUsername: z.string(),
        reviewerUsernames: z.array(z.string()),
        labels: z.array(z.string()).optional().nullable(),
    })
    .strict();

const privateMergeRequestSchema = basePropertiesSchema.extend({ ...mergeRequestStatisticsSchema.shape }).strict();

export const mergeRequestsSchema = z.object({
    publicMergeRequests: z.array(publicMergeRequestSchema),
    privateMergeRequests: z.array(privateMergeRequestSchema),
});

export abstract class MergeRequestETLProcessor extends ETLProcessor<
    { mergeRequests: GitLabMRs[]; additionalInfo: Map<string, AdditionalMRInfo> },
    z.infer<typeof mergeRequestsSchema>
> {
    protected getProcessorName(): string {
        return "merge_requests";
    }

    protected getSchema(): z.ZodObject {
        return mergeRequestsSchema;
    }

    protected abstract get queryType(): {
        query: string;
        property: string;
        mrType: "Reviewed" | "Authored" | "Assigned";
    };

    #uniqueMergeRequests(dailyData: GitLabMRs[]): MergeRequest[] {
        const seen = new Set<string>();
        const unique: MergeRequest[] = [];

        for (const day of dailyData) {
            for (const mr of day.user[this.queryType.property].nodes) {
                if (seen.has(mr.id)) {
                    continue;
                }
                seen.add(mr.id);
                unique.push(mr);
            }
        }

        return unique;
    }

    #groupMRsByProject(mrs: MergeRequest[]): Map<string, string[]> {
        const mrsByProject = new Map<string, string[]>();

        for (const mr of mrs) {
            const projectPath = mr.project.fullPath;
            if (!mrsByProject.has(projectPath)) {
                mrsByProject.set(projectPath, []);
            }
            const iids = mrsByProject.get(projectPath);
            if (iids) {
                iids.push(mr.iid);
            }
        }

        return mrsByProject;
    }

    async #fetchMRNotes(projectPath: string, iid: string): Promise<MRNote[]> {
        const allNotes: MRNote[] = [];
        let hasNextPage = true;
        let page = 1;
        let cursor: string | null = null;

        while (hasNextPage) {
            try {
                this.logger.safe(`Fetching notes for MR ${projectPath}!${iid}, page ${page}`);
                const response: MergeRequestNotesResponse = await this.client.fetchGql<MergeRequestNotesResponse>(
                    mergeRequestNotesQuery,
                    {
                        fullPath: projectPath,
                        iid,
                        after: cursor,
                    },
                );

                allNotes.push(...response.project.mergeRequest.notes.nodes);
                hasNextPage = response.project.mergeRequest.notes.pageInfo.hasNextPage;
                cursor = response.project.mergeRequest.notes.pageInfo.endCursor;
                page++;
            } catch (error) {
                this.logger.error(`Failed to fetch notes for MR ${loggableRef(projectPath)}!${iid}: ${error}`);
                break;
            }
        }

        return allNotes;
    }

    async #fetchMRCommits(projectPath: string, iid: string): Promise<MRCommit[]> {
        const allCommits: MRCommit[] = [];
        let hasNextPage = true;
        let page = 1;
        let cursor: string | null = null;

        while (hasNextPage) {
            try {
                this.logger.safe(`Fetching commits for MR ${projectPath}!${iid}, page ${page}`);

                const response: MergeRequestCommitsResponse = await this.client.fetchGql<MergeRequestCommitsResponse>(
                    mergeRequestCommitsQuery,
                    {
                        fullPath: projectPath,
                        iid,
                        after: cursor,
                    },
                );

                allCommits.push(...response.project.mergeRequest.commits.nodes);
                hasNextPage = response.project.mergeRequest.commits.pageInfo.hasNextPage;
                cursor = response.project.mergeRequest.commits.pageInfo.endCursor;
                page++;
            } catch (error) {
                this.logger.error(`Failed to fetch commits for MR ${loggableRef(projectPath)}!${iid}: ${error}`);
                break;
            }
        }

        return allCommits;
    }

    async #fetchMRPipelines(projectPath: string, iid: string): Promise<MRPipeline[]> {
        const allPipelines: MRPipeline[] = [];
        let hasNextPage = true;
        let page = 1;
        let cursor: string | null = null;

        while (hasNextPage) {
            try {
                this.logger.safe(`Fetching pipelines for MR ${projectPath}!${iid}, page ${page}`);
                const response: MergeRequestPipelinesResponse =
                    await this.client.fetchGql<MergeRequestPipelinesResponse>(mergeRequestPipelinesQuery, {
                        fullPath: projectPath,
                        iid,
                        after: cursor,
                    });

                allPipelines.push(...response.project.mergeRequest.pipelines.nodes);
                hasNextPage = response.project.mergeRequest.pipelines.pageInfo.hasNextPage;
                cursor = response.project.mergeRequest.pipelines.pageInfo.endCursor;
                page++;
            } catch (error) {
                this.logger.error(`Failed to fetch pipelines for MR ${loggableRef(projectPath)}!${iid}: ${error}`);
                break;
            }
        }

        return allPipelines;
    }

    protected async extract(): Promise<
        { error: Error } | { data: { mergeRequests: GitLabMRs[]; additionalInfo: Map<string, AdditionalMRInfo> } }
    > {
        try {
            const dateRanges = getMonthDateRanges(this.config.year);
            const months = [
                "january",
                "february",
                "march",
                "april",
                "may",
                "june",
                "july",
                "august",
                "september",
                "october",
                "november",
                "december",
            ];
            const dayDateRanges = months.flatMap((_, i) => getDayDateRanges(this.config.year, i));
            this.logger.info(`Fetching MRs for ${dateRanges.length} months and ${dayDateRanges.length} days`);
            const dailyData: GitLabMRs[] = new Array(dayDateRanges.length);
            const pQueue = new PQueue({ concurrency: 10 });

            dayDateRanges.map((range, i) =>
                pQueue.add(async () => {
                    this.logger.info(`Fetching MRs for ${range.start} for user ${this.config.username}`);
                    const data = await this.client.fetchGql<GitLabMRs>(this.queryType.query, {
                        username: this.config.username,
                        startDate: range.start,
                        endDate: range.end,
                    });
                    dailyData[i] = data;
                    this.logger.info(`Found ${data.user[this.queryType.property].nodes.length} MRs`);
                }),
            );

            await pQueue.onIdle();
            this.logger.info(`Fetched ${dailyData.length} days of MRs`);

            const combinedMergeRequests = this.#uniqueMergeRequests(dailyData);

            const mrsByProject = this.#groupMRsByProject(combinedMergeRequests);
            const additionalInfo = new Map<string, AdditionalMRInfo>();
            const additionalInfoQueue = new PQueue({ concurrency: 5 });

            const batchSize = 10;
            for (const [projectPath, iids] of mrsByProject.entries()) {
                for (let i = 0; i < iids.length; i += batchSize) {
                    const batchIids = iids.slice(i, i + batchSize);

                    additionalInfoQueue.add(async () => {
                        try {
                            const response = await this.client.fetchGql<AdditionalMRInfoResponse>(
                                additionalMRInfoQuery,
                                {
                                    fullPath: projectPath,
                                    iids: batchIids,
                                },
                            );

                            for (const node of response.project.mergeRequests.nodes) {
                                additionalInfo.set(`${projectPath}:${node.iid}`, {
                                    labels: node.labels,
                                    milestone: node.milestone,
                                });
                            }
                        } catch (error) {
                            this.logger.error(
                                `Failed to fetch additional info for MRs ${batchIids.join(", ")} in ${loggableRef(projectPath)}: ${error instanceof Error ? error.message : String(error)}`,
                            );
                        }
                    });
                }
            }

            await additionalInfoQueue.onIdle();

            const detailsQueue = new PQueue({ concurrency: 5 });
            for (const mr of combinedMergeRequests) {
                detailsQueue.add(async () => {
                    try {
                        const [notes, commits, pipelines] = await Promise.all([
                            this.#fetchMRNotes(mr.project.fullPath, mr.iid),
                            this.#fetchMRCommits(mr.project.fullPath, mr.iid),
                            this.#fetchMRPipelines(mr.project.fullPath, mr.iid),
                        ]);

                        mr.notes = { nodes: notes };
                        mr.commits = { nodes: commits };
                        mr.pipelines = { nodes: pipelines };
                    } catch (error) {
                        this.logger.error(
                            `Failed to fetch details for MR ${loggableRef(mr.project.fullPath)}!${mr.iid}: ${error}`,
                        );
                    }
                });
            }

            await detailsQueue.onIdle();

            return { data: { mergeRequests: dailyData, additionalInfo } };
        } catch (error) {
            return {
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    }

    protected async transform(data: {
        mergeRequests: GitLabMRs[];
        additionalInfo: Map<string, AdditionalMRInfo>;
    }): Promise<z.infer<typeof mergeRequestsSchema>> {
        const combinedMergeRequests = this.#uniqueMergeRequests(data.mergeRequests);
        this.logger.info(`Found ${combinedMergeRequests.length} MRs`);

        const publicMergeRequests: z.infer<typeof publicMergeRequestSchema>[] = [];
        const privateMergeRequests: z.infer<typeof privateMergeRequestSchema>[] = [];

        for (const mr of combinedMergeRequests) {
            const mrStats = getMergeRequestStatistics(mr);
            const { isPrivate, reason } = await this.#isMRPrivate(mr);
            const sharedProperties = {
                mrType: this.queryType.mrType,
                createdAt: mr.createdAt,
                mergedAt: mr.mergedAt,
                mrId: mr.id,
                projectId: mr.project.id,
            };

            const mrStatsProperties = {
                commentCounts: mrStats.commentCounts,
                commitCounts: mrStats.commitCounts,
                reviewDurationSeconds: mrStats.reviewDurationSeconds,
                totalLinesAdded: mrStats.totalLinesAdded,
                totalLinesDeleted: mrStats.totalLinesDeleted,
                fileTypeCounts: mrStats.fileTypeCounts,
                pipelineCount: mrStats.pipelineCount,
                pipelineDuration: mrStats.pipelineDuration,
                pipelineCoverage: mrStats.pipelineCoverage,
                jobCount: mrStats.jobCount,
                jobDuration: mrStats.jobDuration,
                jobStatusCounts: mrStats.jobStatusCounts,
            } satisfies z.infer<typeof mergeRequestStatisticsSchema>;

            const additionalMRInfo = data.additionalInfo.get(`${mr.project.fullPath}:${mr.iid}`);

            if (isPrivate) {
                this.logger.safe(`Marking MR ${mr.project.fullPath}!${mr.iid} as private: ${reason}`);
                privateMergeRequests.push({
                    ...sharedProperties,
                    ...mrStatsProperties,
                    private: true,
                } satisfies z.infer<typeof privateMergeRequestSchema>);
                continue;
            }

            publicMergeRequests.push({
                ...sharedProperties,
                ...mrStatsProperties,
                private: isPrivate,
                id: mr.id,
                iid: mr.iid,
                projectId: mr.project.id,
                authorUsername: mr.author.username,
                diffStats: mr.diffStats,
                projectName: mr.project.name,
                projectFullPath: mr.project.fullPath,
                projectGroupFullPath: mr.project.group?.fullPath,
                title: mr.title,
                webUrl: mr.webUrl,
                state: mr.state,
                reviewerUsernames: mr.reviewers.nodes.map((reviewer) => reviewer.username),
                labels: additionalMRInfo?.labels.nodes.map((label) => label.title),
                milestone: additionalMRInfo?.milestone?.title,
            });
        }

        return {
            publicMergeRequests: publicMergeRequests,
            privateMergeRequests: privateMergeRequests,
        };
    }

    async #isMRPrivate(mr: MergeRequest): Promise<{ isPrivate: boolean; reason: string }> {
        return isMergeRequestPrivate(
            {
                projectFullPath: mr.project.fullPath,
                groupFullPath: mr.project.group?.fullPath,
            },
            this.projectInfoClient,
            this.groupInfoClient,
        );
    }
}

/**
 * Reusable method for both the ETL and the network graph.
 * TODO: Move to a shared location.
 */
export const isMergeRequestPrivate = async (
    mr: {
        projectFullPath?: string | null;
        groupFullPath?: string | null;
    },
    projectInfoClient: ProjectInfoClient,
    groupInfoClient: GroupInfoClient,
) => {
    if (!mr.projectFullPath) return { isPrivate: true, reason: "No project" };
    const projectInfo = await projectInfoClient.projectPublicSettings(mr.projectFullPath, "fullPath");
    let groupVisibilitySettings: { isVisible: boolean; reason: string } | undefined;
    if (mr.groupFullPath) {
        groupVisibilitySettings = await groupInfoClient.isGroupVisible(mr.groupFullPath, "fullPath");
    }
    if (!projectInfo.mrsPublic) {
        return { isPrivate: true, reason: "MRs are not public" };
    }
    if (!projectInfo.projectPublic) {
        return { isPrivate: true, reason: "Project is not public" };
    }
    if (groupVisibilitySettings && !groupVisibilitySettings.isVisible) {
        return { isPrivate: true, reason: groupVisibilitySettings.reason };
    }
    return { isPrivate: false, reason: "MR is public" };
};
