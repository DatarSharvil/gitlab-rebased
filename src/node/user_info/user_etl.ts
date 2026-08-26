import PQueue from "p-queue";
import { z } from "zod";
import { formatAvatarUrl } from "../../shared/handleAvatarUrl";
import { ETLProcessor } from "../etl_processor";
import { loggableRef } from "../logger";
import { type GitLabUserDetails, query } from "../user_info/user_fetch";

const userProjectSchema = z.object({
    projectName: z.string(),
    projectPath: z.string(),
    visibility: z.literal("public"),
    commitCount: z.number(),
    accessLevel: z.enum(["OWNER", "MAINTAINER", "DEVELOPER"]),
    groupVisibility: z.enum(["public"]).nullable().optional(),
    groupName: z.string().nullable().optional(),
    groupPath: z.string().nullable().optional(),
});

export const userInfoSchema = z.object({
    username: z.string(),
    name: z.string(),
    publicEmail: z.string(),
    avatarUrl: z.string(),
    webUrl: z.string(),
    joinedAt: z.string(),
    bio: z.string(),
    userProjects: z.array(userProjectSchema),
});

type ProjectData = {
    projectName: string;
    projectPath: string;
    visibility: "public";
    commitCount: number;
    accessLevel: "OWNER" | "MAINTAINER" | "DEVELOPER";
    groupVisibility?: "public";
    groupName: string | null;
    groupPath: string | null;
};

export class UserETLProcessor extends ETLProcessor<GitLabUserDetails, z.infer<typeof userInfoSchema>> {
    protected getProcessorName(): string {
        return "user_info";
    }

    protected getSchema(): z.ZodObject {
        return userInfoSchema;
    }

    protected async extract(): Promise<{ error: Error } | { data: GitLabUserDetails }> {
        try {
            const result = await this.client.fetchGql<GitLabUserDetails>(query, {
                username: this.config.username,
            });
            return { data: result };
        } catch (error) {
            return {
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    }

    protected async transform(data: GitLabUserDetails): Promise<z.infer<typeof userInfoSchema>> {
        const queue = new PQueue({ concurrency: 5 });
        const userProjectsData: ProjectData[] = [];

        for (const project of data.user.projectMemberships.nodes) {
            if (
                project.accessLevel.stringValue === "OWNER" ||
                project.accessLevel.stringValue === "MAINTAINER" ||
                project.accessLevel.stringValue === "DEVELOPER"
            ) {
                queue.add(async () => {
                    try {
                        const projectInfo = await this.projectInfoClient.projectPublicSettings(
                            project.project.fullPath,
                            "fullPath",
                        );
                        if (!projectInfo.projectPublic) {
                            return;
                        }

                        if (project.project.group) {
                            const groupVisibility = await this.groupInfoClient.isGroupVisible(
                                project.project.group.fullPath,
                                "fullPath",
                            );
                            if (!groupVisibility.isVisible) {
                                return;
                            }
                        }

                        userProjectsData.push({
                            projectName: project.project.name,
                            projectPath: project.project.fullPath,
                            visibility: "public" as const,
                            commitCount: project.project.statistics?.commitCount ?? 0,
                            accessLevel: project.accessLevel.stringValue as "OWNER" | "MAINTAINER" | "DEVELOPER",
                            groupVisibility: project.project.group?.visibility as "public" | undefined,
                            groupName: project.project.group?.name ?? null,
                            groupPath: project.project.group?.fullPath ?? null,
                        });
                    } catch (error) {
                        this.logger.error(
                            `Failed to check visibility for project ${loggableRef(project.project.fullPath)}: ${error}`,
                        );
                    }
                });
            }
        }

        await queue.onIdle();

        return {
            username: data.user.username,
            name: data.user.name,
            publicEmail: data.user.publicEmail,
            avatarUrl: formatAvatarUrl(data.user.avatarUrl, this.config.instanceUrl) ?? "",
            webUrl: data.user.webUrl,
            joinedAt: data.user.createdAt,
            bio: data.user.bio,
            userProjects: userProjectsData.sort((a, b) => b.commitCount - a.commitCount),
        };
    }
}
