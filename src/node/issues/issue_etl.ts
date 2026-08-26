import PQueue from "p-queue";
import { z } from "zod";
import { ETLProcessor } from "../etl_processor";
import type { GroupInfoClient } from "../groups/group_info_client";
import type { ProjectInfoClient } from "../projects/project_info_client";
import {
    type GitLabIssues,
    type Issue,
    type IssueNote,
    type IssueNotesResponse,
    issueAssignedQuery,
    issueAuthoredQuery,
    issueNotesQuery,
    type Project,
    type ProjectResponse,
    projectDetailsQuery,
} from "./issue_fetch";
import { getIssueStatistics, issueStatisticsSchema } from "./issue_statistics";

const baseIssueSchema = z
    .object({
        issueTypes: z.array(z.union([z.literal("Authored"), z.literal("Assigned")])),
        issueId: z.string(),
        projectId: z.string(),
        private: z.boolean(),
        createdAt: z.string(),
        updatedAt: z.string().nullable(),
        closedAt: z.string().nullable(),
        confidential: z.boolean(),
        weight: z.number().nullable(),
        state: z.string(),
        hasBlockingIssues: z.boolean(),
        hasEpic: z.boolean(),
        milestone: z.string().nullable(),
    })
    .extend({ ...issueStatisticsSchema.shape });

export const publicIssueSchema = baseIssueSchema
    .extend({
        private: z.literal(false),
        confidential: z.literal(false),
        projectVisibility: z.literal("public"),
        projectGroupVisibility: z.literal("public").optional().nullable(),
        id: z.string(),
        iid: z.string(),
        title: z.string(),
        description: z.string().nullable(),
        webUrl: z.string(),
        projectName: z.string(),
        projectFullPath: z.string(),
        projectId: z.string(),
        projectGroupId: z.string().optional().nullable(),
        projectGroupFullPath: z.string().optional().nullable(),
        authorUsername: z.string(),
        assigneeUsernames: z.array(z.string()),
        labels: z.array(z.string()),
        epicId: z.string().optional().nullable(),
    })
    .strict();

const privateIssueSchema = baseIssueSchema.strict();

export const issuesSchema = z.object({
    publicIssues: z.array(publicIssueSchema),
    privateIssues: z.array(privateIssueSchema),
});

export type IssueWithType = Issue & {
    issueType: "Authored" | "Assigned";
};

export class IssueETLProcessor extends ETLProcessor<IssueWithType[], z.infer<typeof issuesSchema>> {
    protected getProcessorName(): string {
        return "issues";
    }

    protected getSchema(): z.ZodObject {
        return issuesSchema;
    }

    #allAuthoredIssues: Map<string, IssueWithType> = new Map();
    #allAssignedIssues: Map<string, IssueWithType> = new Map();
    #projectCache: Map<string, Project> = new Map();

    protected async extract(): Promise<{ error: Error } | { data: IssueWithType[] }> {
        try {
            const queue = new PQueue({ concurrency: 5 });

            await Promise.all([this.#fetchIssues("Authored", queue), this.#fetchIssues("Assigned", queue)]);

            await queue.onIdle();

            return {
                data: [...this.#allAuthoredIssues.values(), ...this.#allAssignedIssues.values()],
            };
        } catch (error) {
            return {
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    }

    async #fetchIssues(type: "Authored" | "Assigned", queue: PQueue) {
        let hasNextPage = true;
        let cursor: string | null = null;
        const query = type === "Authored" ? issueAuthoredQuery : issueAssignedQuery;

        const year = Number(this.config.year);
        const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)).toISOString();
        const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)).toISOString();

        while (hasNextPage) {
            const response: GitLabIssues = await this.client.fetchGql<GitLabIssues>(query, {
                username: this.config.username,
                after: cursor,
                startDate,
                endDate,
            });

            for (const issue of response.issues.nodes) {
                queue.add(() => this.#processIssue(issue, type));
            }

            hasNextPage = response.issues.pageInfo.hasNextPage;
            cursor = response.issues.pageInfo.endCursor;
        }
    }

    async #processIssue(issue: Issue, type: "Authored" | "Assigned") {
        this.logger.info(`Processing issue ${issue.id} of type ${type}`);

        if (!this.#projectCache.has(issue.projectId)) {
            const projectGid = `gid://gitlab/Project/${issue.projectId}`;
            try {
                this.logger.info(`Fetching project details for ${issue.projectId}`);
                const response = await this.client.fetchGql<ProjectResponse>(projectDetailsQuery, {
                    ids: [projectGid],
                });
                const project = response.projects.nodes[0];
                if (project) {
                    this.#projectCache.set(issue.projectId, project);
                } else {
                    this.logger.error(`No project found for ID ${issue.projectId}`);
                    return;
                }
            } catch (error) {
                this.logger.error(`Failed to fetch project details for ${issue.projectId}: ${error}`);
                return;
            }
        }

        const notes = await this.#fetchIssueNotes(issue);
        const issueWithDetails: IssueWithType = {
            ...issue,
            project: this.#projectCache.get(issue.projectId),
            notes: { nodes: notes },
            issueType: type,
        };

        if (type === "Authored") {
            this.#allAuthoredIssues.set(issue.id, issueWithDetails);
        } else {
            this.#allAssignedIssues.set(issue.id, issueWithDetails);
        }
    }

    async #fetchIssueNotes(issue: Issue): Promise<IssueNote[]> {
        const allNotes: IssueNote[] = [];
        let hasNextPage = true;
        let page = 1;
        let cursor: string | null = null;

        while (hasNextPage) {
            try {
                this.logger.info(`Fetching notes for issue ${issue.id} (page ${page})`);
                const response: IssueNotesResponse = await this.client.fetchGql<IssueNotesResponse>(issueNotesQuery, {
                    id: issue.id,
                    after: cursor,
                });

                allNotes.push(...response.issue.notes.nodes);
                hasNextPage = response.issue.notes.pageInfo.hasNextPage;
                cursor = response.issue.notes.pageInfo.endCursor;
                page++;
            } catch (error) {
                this.logger.error(`Failed to fetch notes for issue ${issue.id}: ${error}`);
                break;
            }
        }

        return allNotes;
    }

    #uniqueIssuesWithTypes(issues: IssueWithType[]) {
        const uniqueIssues = new Map<string, Issue & { issueTypes: ("Authored" | "Assigned")[] }>();

        for (const issue of issues) {
            const existingIssue = uniqueIssues.get(issue.id);
            if (existingIssue) {
                existingIssue.issueTypes.push(issue.issueType);
            } else {
                uniqueIssues.set(issue.id, { ...issue, issueTypes: [issue.issueType] });
            }
        }

        return Array.from(uniqueIssues.values());
    }

    protected async transform(data: IssueWithType[]): Promise<z.infer<typeof issuesSchema>> {
        const publicIssues: z.infer<typeof publicIssueSchema>[] = [];
        const privateIssues: z.infer<typeof privateIssueSchema>[] = [];

        const uniqueIssuesWithTypes = this.#uniqueIssuesWithTypes(data);

        for (const issue of uniqueIssuesWithTypes) {
            const project = issue.project;
            if (!project) {
                this.logger.error(`Missing project information for issue ${issue.id}`);
                continue;
            }

            const { isPrivate, reason } = await this.#isIssuePrivate(issue);
            const issueStats = getIssueStatistics(issue);

            const sharedProperties = {
                issueTypes: issue.issueTypes,
                issueId: issue.id,
                projectId: project.id,
                createdAt: issue.createdAt,
                updatedAt: issue.updatedAt,
                closedAt: issue.closedAt,
                weight: issue.weight,
                state: issue.state,
                hasBlockingIssues: issue.blockedByIssues.nodes.length > 0,
                hasEpic: !!issue.epic,
                milestone: issue.milestone?.title ?? null,
                ...issueStats,
            };

            const redact = () =>
                privateIssues.push({
                    ...sharedProperties,
                    private: true,
                    confidential: issue.confidential,
                } satisfies z.infer<typeof privateIssueSchema>);

            if (isPrivate) {
                this.logger.safe(`Marking issue ${project.fullPath} ${issue.id} as private: ${reason}`);
                redact();
                continue;
            }

            const group = project.group;
            if (issue.confidential || project.visibility !== "public" || (group && group.visibility !== "public")) {
                this.logger.safe(`Marking issue ${project.fullPath} ${issue.id} as private: raw visibility facts`);
                redact();
                continue;
            }

            publicIssues.push({
                ...sharedProperties,
                private: isPrivate,
                confidential: issue.confidential,
                id: issue.id,
                iid: issue.iid,
                title: issue.title,
                description: issue.description,
                webUrl: issue.webUrl,
                projectName: project.name,
                projectFullPath: project.fullPath,
                projectVisibility: project.visibility,
                projectGroupId: group?.id,
                projectGroupFullPath: group?.fullPath,
                projectGroupVisibility: group && group.visibility === "public" ? group.visibility : null,
                authorUsername: issue.author?.username ?? "unknown",
                assigneeUsernames: issue.assignees?.nodes.map((assignee) => assignee.username) ?? [],
                labels: issue.labels.nodes.map((label) => label.title),
                epicId: issue.epic?.id,
            });
        }

        return {
            publicIssues,
            privateIssues,
        };
    }

    async #isIssuePrivate(issue: Issue & { project?: Project }): Promise<{ isPrivate: boolean; reason: string }> {
        return isIssuePrivate(
            {
                projectPath: issue.project?.fullPath,
                groupPath: issue.project?.group?.fullPath,
                confidential: issue.confidential,
            },
            this.projectInfoClient,
            this.groupInfoClient,
        );
    }
}

/**
 * Check if an issue is private based on its project and group settings.
 * Reusable method for both the ETL and the network graph.
 * TODO: Move to a shared location.
 */
export const isIssuePrivate = async (
    issueData: {
        projectPath?: string | null;
        groupPath?: string | null;
        confidential: boolean;
    },
    projectInfoClient: ProjectInfoClient,
    groupInfoClient: GroupInfoClient,
) => {
    if (!issueData.projectPath) return { isPrivate: true, reason: "No project" };
    const projectInfo = await projectInfoClient.projectPublicSettings(issueData.projectPath, "fullPath");
    if (issueData.confidential) {
        return { isPrivate: true, reason: "Issue is confidential" };
    }
    if (!projectInfo.projectPublic) {
        return { isPrivate: true, reason: "Project is not public" };
    }
    if (!projectInfo.issuesPublic) {
        return { isPrivate: true, reason: "Issues are not public" };
    }
    let groupVisibilitySettings: { isVisible: boolean; reason: string } | undefined;
    if (issueData.groupPath) {
        groupVisibilitySettings = await groupInfoClient.isGroupVisible(issueData.groupPath, "fullPath");
    }
    if (groupVisibilitySettings && !groupVisibilitySettings.isVisible) {
        return { isPrivate: true, reason: groupVisibilitySettings.reason };
    }
    return { isPrivate: false, reason: "Issue is public" };
};
