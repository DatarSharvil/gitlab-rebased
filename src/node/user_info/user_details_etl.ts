import { readFile } from "node:fs/promises";
import PQueue from "p-queue";
import { z } from "zod";
import { AUTHORED_MRS_FILENAME } from "../authored_merge_requests/authored_mrs_etl";
import type { epicsSchema } from "../epics/epics_etl";
import { ETLProcessor } from "../etl_processor";
import type { issuesSchema } from "../issues/issue_etl";
import type { mergeRequestsSchema } from "../merge_request/merge_request_etl";
import { REVIEWED_MRS_FILENAME } from "../reviewed_merge_requests/reviewed_mrs_etl";
import { type UserDetailsResponse, userDetailsQuery } from "./user_details_fetch";

const starredProjectSchema = z.object({
    id: z.string(),
    name: z.string(),
    fullPath: z.string(),
    groupFullPath: z.string().nullable(),
});

export const userDetailsOutputSchema = z.object({
    users: z.array(
        z.object({
            username: z.string(),
            bio: z.string().nullable(),
            avatarUrl: z.string(),
            createdAt: z.string(),
            groupCount: z.number().nullable(),
            webPath: z.string(),
            jobTitle: z.string().nullable(),
            organization: z.string().nullable(),
            starredProjects: z.array(starredProjectSchema),
        }),
    ),
});

type UserDetailsData = {
    usernames: Set<string>;
    details: UserDetailsResponse;
};

export class UserDetailsETLProcessor extends ETLProcessor<UserDetailsData, z.infer<typeof userDetailsOutputSchema>> {
    protected getProcessorName(): string {
        return "user_details";
    }

    protected getSchema(): z.ZodObject {
        return userDetailsOutputSchema;
    }

    async #collectUniqueUsernames(): Promise<Set<string>> {
        const uniqueUsernames = new Set<string>();

        const [reviewedMRs, authoredMRs, issues, epics] = await Promise.all([
            readFile(`${this.config.outputPath}/${REVIEWED_MRS_FILENAME}.json`, "utf-8"),
            readFile(`${this.config.outputPath}/${AUTHORED_MRS_FILENAME}.json`, "utf-8"),
            readFile(`${this.config.outputPath}/issues.json`, "utf-8"),
            readFile(`${this.config.outputPath}/epics.json`, "utf-8"),
        ]);

        const reviewedMRsData = JSON.parse(reviewedMRs) as z.infer<typeof mergeRequestsSchema>;
        const authoredMRsData = JSON.parse(authoredMRs) as z.infer<typeof mergeRequestsSchema>;
        const issuesData = JSON.parse(issues) as z.infer<typeof issuesSchema>;
        const epicsData = JSON.parse(epics) as z.infer<typeof epicsSchema>;

        const processMRs = (mrs: z.infer<typeof mergeRequestsSchema>) => {
            for (const mr of mrs.publicMergeRequests) {
                uniqueUsernames.add(mr.authorUsername);
                for (const username of mr.reviewerUsernames) {
                    uniqueUsernames.add(username);
                }
                for (const commitCount of mr.commitCounts) {
                    uniqueUsernames.add(commitCount.author);
                }
                for (const commentCount of mr.commentCounts) {
                    uniqueUsernames.add(commentCount.author);
                }
            }
        };

        processMRs(reviewedMRsData);
        processMRs(authoredMRsData);

        for (const issue of issuesData.publicIssues) {
            if (issue.authorUsername) {
                uniqueUsernames.add(issue.authorUsername);
            }
            for (const username of issue.assigneeUsernames) {
                uniqueUsernames.add(username);
            }
            for (const commentCount of issue.commentCounts) {
                uniqueUsernames.add(commentCount.author);
            }
        }

        for (const epic of epicsData.publicEpics) {
            uniqueUsernames.add(epic.authorUsername);
            for (const username of epic.participantUsernames) {
                uniqueUsernames.add(username);
            }
            for (const commentCount of epic.commentCounts) {
                uniqueUsernames.add(commentCount.author);
            }
        }

        return uniqueUsernames;
    }

    protected async extract(): Promise<{ error: Error } | { data: UserDetailsData }> {
        try {
            const uniqueUsernames = await this.#collectUniqueUsernames();
            this.logger.info(`Found ${uniqueUsernames.size} unique usernames`);

            const usernamesArray = Array.from(uniqueUsernames).sort();

            const batchSize = 10;
            const batches = [];
            for (let i = 0; i < usernamesArray.length; i += batchSize) {
                batches.push(usernamesArray.slice(i, i + batchSize));
            }

            const queue = new PQueue({ concurrency: 5 });
            const responses: UserDetailsResponse[] = [];

            for (const batch of batches) {
                this.logger.safe(`Fetching user details for batch: ${batch.join(", ")}`);
                queue.add(async () => {
                    try {
                        const response = await this.client.fetchGql<UserDetailsResponse>(userDetailsQuery, {
                            usernames: batch,
                        });
                        responses.push(response);
                    } catch (error) {
                        this.logger.error(`Failed to fetch user details for batch: ${error}`);
                    }
                });
            }

            await queue.onIdle();

            const combinedResponse: UserDetailsResponse = {
                users: {
                    nodes: responses.flatMap((response) => response.users.nodes),
                },
            };

            return {
                data: {
                    usernames: uniqueUsernames,
                    details: combinedResponse,
                },
            };
        } catch (error) {
            return {
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    }

    protected async transform(data: UserDetailsData): Promise<z.infer<typeof userDetailsOutputSchema>> {
        const queue = new PQueue({ concurrency: 5 });
        const users: z.infer<typeof userDetailsOutputSchema>["users"] = [];

        for (const user of data.details.users.nodes) {
            queue.add(async () => {
                const starredProjects = await Promise.all(
                    user.starredProjects.nodes.map(async (project) => {
                        if (project.visibility !== "public") {
                            return null;
                        }
                        const projectInfo = await this.projectInfoClient.projectPublicSettings(
                            project.fullPath,
                            "fullPath",
                        );
                        if (!projectInfo.projectPublic) {
                            return null;
                        }

                        if (project.group) {
                            if (project.group.visibility !== "public") {
                                return null;
                            }
                            const groupVisibility = await this.groupInfoClient.isGroupVisible(
                                project.group.fullPath,
                                "fullPath",
                            );
                            if (!groupVisibility.isVisible) {
                                return null;
                            }
                        }

                        return {
                            id: project.id,
                            name: project.name,
                            fullPath: project.fullPath,
                            groupFullPath: project.group?.fullPath ?? null,
                        };
                    }),
                );

                users.push({
                    username: user.username,
                    bio: user.bio,
                    avatarUrl: user.avatarUrl,
                    createdAt: user.createdAt,
                    groupCount: user.groupCount,
                    webPath: user.webPath,
                    jobTitle: user.jobTitle,
                    organization: user.organization,
                    starredProjects:
                        starredProjects.length > 0
                            ? starredProjects.filter((p): p is z.infer<typeof starredProjectSchema> => p !== null)
                            : [],
                });
            });
        }

        await queue.onIdle();

        return {
            users,
        };
    }
}
