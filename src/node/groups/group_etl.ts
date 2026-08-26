import PQueue from "p-queue";
import { z } from "zod";
import { ETLProcessor } from "../etl_processor";
import { type GroupNode, type UserGroupsQueryVariables, type UserGroupsResponse, userGroupsQuery } from "./group_fetch";
import { isGroupGid } from "./group_info";

export const groupSchema = z.object({
    id: z.string(),
    fullPath: z.string(),
    visibility: z.enum(["public", "private"]),
});

export const groupsSchema = z.object({
    groups: z.array(groupSchema),
});

interface GroupData {
    groups: GroupNode[];
}

export class GroupETLProcessor extends ETLProcessor<GroupData, z.infer<typeof groupsSchema>> {
    protected getProcessorName(): string {
        return "groups";
    }

    protected getSchema(): z.ZodObject {
        return groupsSchema;
    }

    #convertVisibility(visibility: "public" | "private" | "internal"): "public" | "private" {
        return visibility === "internal" ? "private" : visibility;
    }

    protected async extract(): Promise<{ error: Error } | { data: GroupData }> {
        try {
            const allGroups = new Set<GroupNode>();
            const processedPaths = new Set<string>();
            const queue = new PQueue({ concurrency: 5 });

            const addGroup = (group: GroupNode) => {
                if (!processedPaths.has(group.fullPath)) {
                    processedPaths.add(group.fullPath);
                    allGroups.add(group);
                }
            };

            const fetchGroupInfo = async (input: string) => {
                const isGid = isGroupGid(input);

                if (processedPaths.has(input)) {
                    this.logger.info(`Already processed ${input}, skipping`);
                    return;
                }

                const groupInfo = isGid
                    ? await this.groupInfoClient.getGroupInfoByGroupId(input)
                    : await this.groupInfoClient.getGroupInfoByFullPath(input);
                if (!groupInfo) {
                    return;
                }

                addGroup({
                    id: groupInfo.groupId,
                    fullPath: groupInfo.fullPath,
                    visibility: this.#convertVisibility(groupInfo.visibility),
                });
                if (!groupInfo.parentId) {
                    return;
                }

                queue.add(() => fetchGroupInfo(groupInfo.parentId as string));
            };

            let hasNextPage = true;
            let cursor: string | null = null;

            while (hasNextPage) {
                const response: UserGroupsResponse = await this.client.fetchGql<UserGroupsResponse>(userGroupsQuery, {
                    username: this.config.username,
                    after: cursor ?? undefined,
                } satisfies UserGroupsQueryVariables);

                for (const membership of response.user.groupMemberships.nodes) {
                    const { group } = membership;

                    queue.add(() => fetchGroupInfo(group.fullPath));
                }

                hasNextPage = response.user.groupMemberships.pageInfo.hasNextPage;
                cursor = response.user.groupMemberships.pageInfo.endCursor;
            }

            await queue.onIdle();

            return {
                data: {
                    groups: Array.from(allGroups),
                },
            };
        } catch (error) {
            return {
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    }

    protected async transform(data: GroupData): Promise<z.infer<typeof groupsSchema>> {
        return {
            groups: data.groups.map((group) => ({
                id: group.id,
                fullPath: group.fullPath,
                visibility: group.visibility,
            })),
        };
    }
}
