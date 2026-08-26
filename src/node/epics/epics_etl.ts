import PQueue from "p-queue";
import { z } from "zod";
import { ETLProcessor } from "../etl_processor";
import type { groupsSchema } from "../groups/group_etl";
import type { GroupInfoClient } from "../groups/group_info_client";
import type {
    Epic,
    EpicDetailsResponse,
    EpicNote,
    EpicNotesResponse,
    EpicWorkItem,
    EpicWorkItemsResponse,
} from "./epics_fetch";
import {
    epicAssignedWorkItemsQuery,
    epicAuthoredWorkItemsQuery,
    epicDetailsQuery,
    epicNotesQuery,
} from "./epics_fetch";

const epicStatisticsSchema = z.object({
    commentCounts: z.array(
        z.object({
            author: z.string(),
            numberOfComments: z.number(),
        }),
    ),
    descendantCounts: z.object({
        closedEpics: z.number(),
        closedIssues: z.number(),
        openedEpics: z.number(),
        openedIssues: z.number(),
    }),
    descendantWeightSum: z.object({
        closedIssuesTotal: z.number(),
        openedIssuesTotal: z.number(),
    }),
    healthStatus: z
        .object({
            issuesAtRisk: z.number(),
            issuesOnTrack: z.number(),
            issuesNeedingAttention: z.number(),
        })
        .nullable(),
});

const baseEpicSchema = z
    .object({
        epicTypes: z.array(z.union([z.literal("Authored"), z.literal("Assigned")])),
        id: z.string(),
        groupId: z.string(),
        private: z.boolean(),
        createdAt: z.string(),
        updatedAt: z.string().nullable(),
        closedAt: z.string().nullable(),
        state: z.string(),
        confidential: z.boolean(),
    })
    .extend({ ...epicStatisticsSchema.shape });

export const publicEpicSchema = baseEpicSchema
    .extend({
        private: z.literal(false),
        confidential: z.literal(false),
        groupVisibility: z.literal("public"),
        id: z.string(),
        iid: z.string(),
        title: z.string(),
        description: z.string().nullable(),
        webUrl: z.string(),
        groupId: z.string(),
        groupFullPath: z.string(),
        authorUsername: z.string(),
        participantUsernames: z.array(z.string()),
        ancestors: z.array(
            z
                .object({
                    id: z.string(),
                })
                .strict(),
        ),
        labels: z.array(z.string()),
    })
    .strict();

const privateEpicSchema = baseEpicSchema.strict();

export const epicsSchema = z.object({
    publicEpics: z.array(publicEpicSchema),
    privateEpics: z.array(privateEpicSchema),
});

function getEpicStatistics(epic: Epic) {
    const commentCounts = new Map<string, number>();
    if (epic.notes) {
        for (const note of epic.notes.nodes) {
            const username = note.author.username;
            commentCounts.set(username, (commentCounts.get(username) || 0) + 1);
        }
    }

    return {
        commentCounts: Array.from(commentCounts.entries()).map(([author, count]) => ({
            author,
            numberOfComments: count,
        })),
        descendantCounts: epic.descendantCounts,
        descendantWeightSum: {
            closedIssuesTotal: Number(epic.descendantWeightSum.closedIssuesTotal),
            openedIssuesTotal: Number(epic.descendantWeightSum.openedIssuesTotal),
        },
        healthStatus: epic.healthStatus,
    };
}

export type EpicWithType = Epic & {
    epicType: "Authored" | "Assigned";
};

export class EpicETLProcessor extends ETLProcessor<
    EpicWithType[],
    z.infer<typeof epicsSchema>,
    z.infer<typeof groupsSchema>
> {
    protected getProcessorName(): string {
        return "epics";
    }

    protected getSchema(): z.ZodObject {
        return epicsSchema;
    }

    #allAuthoredEpics: Map<string, EpicWithType> = new Map();
    #allAssignedEpics: Map<string, EpicWithType> = new Map();

    protected async extract(
        incomingData: z.infer<typeof groupsSchema>,
    ): Promise<{ error: Error } | { data: EpicWithType[] }> {
        try {
            const queue = new PQueue({ concurrency: 5 });

            const fetchAuthoredEpics = async (groupPath: string) => {
                let hasNextPage = true;
                let cursor: string | null = null;

                while (hasNextPage) {
                    const response: EpicWorkItemsResponse = await this.client.fetchGql<EpicWorkItemsResponse>(
                        epicAuthoredWorkItemsQuery,
                        {
                            fullPath: groupPath,
                            username: this.config.username,
                            after: cursor,
                        },
                    );

                    for (const workItem of response.group.workItems?.nodes ?? []) {
                        queue.add(() => this.#queueEpicDetails(workItem, groupPath, "Authored"));
                    }

                    hasNextPage = response.group.workItems?.pageInfo.hasNextPage ?? false;
                    cursor = response.group.workItems?.pageInfo.endCursor ?? null;
                }
            };

            const fetchAssignedEpics = async (groupPath: string) => {
                let hasNextPage = true;
                let cursor: string | null = null;

                while (hasNextPage) {
                    const response: EpicWorkItemsResponse = await this.client.fetchGql<EpicWorkItemsResponse>(
                        epicAssignedWorkItemsQuery,
                        {
                            fullPath: groupPath,
                            username: this.config.username,
                            after: cursor,
                        },
                    );

                    for (const workItem of response.group.workItems?.nodes ?? []) {
                        queue.add(() => this.#queueEpicDetails(workItem, groupPath, "Assigned"));
                    }

                    hasNextPage = response.group.workItems?.pageInfo.hasNextPage ?? false;
                    cursor = response.group.workItems?.pageInfo.endCursor ?? null;
                }
            };

            const publicGroups = incomingData.groups.filter((group) => group.visibility === "public");

            for (const group of publicGroups) {
                queue.add(() => fetchAuthoredEpics(group.fullPath));
                queue.add(() => fetchAssignedEpics(group.fullPath));
            }

            await queue.onIdle();

            return {
                data: [...this.#allAuthoredEpics.values(), ...this.#allAssignedEpics.values()],
            };
        } catch (error) {
            return {
                error: error instanceof Error ? error : new Error(String(error)),
            };
        }
    }

    #uniqueEpicsWithTypes(epics: EpicWithType[]) {
        const uniqueEpics = new Map<string, Epic & { epicTypes: ("Authored" | "Assigned")[] }>();

        for (const epic of epics) {
            const existingEpic = uniqueEpics.get(epic.id);
            if (existingEpic) {
                existingEpic.epicTypes.push(epic.epicType);
            } else {
                uniqueEpics.set(epic.id, { ...epic, epicTypes: [epic.epicType] });
            }
        }

        return Array.from(uniqueEpics.values());
    }

    protected async transform(data: EpicWithType[]): Promise<z.infer<typeof epicsSchema>> {
        const publicEpics: z.infer<typeof publicEpicSchema>[] = [];
        const privateEpics: z.infer<typeof privateEpicSchema>[] = [];

        const uniqueEpicsWithTypes = this.#uniqueEpicsWithTypes(data);

        for (const epic of uniqueEpicsWithTypes) {
            if (
                new Date(epic.createdAt).getFullYear() < this.config.year ||
                (epic.updatedAt && new Date(epic.updatedAt).getFullYear() < this.config.year)
            ) {
                this.logger.info(
                    `Skipping epic ${epic.id} as it was created or updated outside of the configured year`,
                );
                continue;
            }
            const { isPrivate, reason } = await this.#isEpicPrivate(epic);
            const epicStats = getEpicStatistics(epic);

            const sharedProperties = {
                epicTypes: epic.epicTypes,
                id: epic.id,
                groupId: epic.group.id,
                createdAt: epic.createdAt,
                updatedAt: epic.updatedAt,
                closedAt: epic.closedAt,
                state: epic.state,
                ...epicStats,
            };

            const redact = () =>
                privateEpics.push({
                    ...sharedProperties,
                    private: true,
                    confidential: epic.confidential,
                } satisfies z.infer<typeof privateEpicSchema>);

            if (isPrivate) {
                this.logger.safe(`Marking epic ${epic.id} as private: ${reason}`);
                redact();
                continue;
            }

            if (epic.confidential || epic.group.visibility !== "public") {
                this.logger.safe(`Marking epic ${epic.id} as private: raw visibility facts`);
                redact();
                continue;
            }

            publicEpics.push({
                ...sharedProperties,
                private: isPrivate,
                confidential: epic.confidential,
                id: epic.id,
                iid: epic.iid,
                title: epic.title,
                description: epic.description,
                webUrl: epic.webUrl,
                groupId: epic.group.id,
                groupFullPath: epic.group.fullPath,
                groupVisibility: epic.group.visibility,
                authorUsername: epic.author.username,
                participantUsernames: epic.participants.nodes.map((participant) => participant.username),
                ancestors: epic.ancestors.nodes.map((ancestor) => ({ id: ancestor.id })),
                labels: epic.labels?.nodes.map((label) => label.title) ?? [],
            });
        }

        return {
            publicEpics,
            privateEpics,
        };
    }

    async #queueEpicDetails(workItem: EpicWorkItem, groupPath: string, epicType: "Authored" | "Assigned") {
        const epic = await this.#fetchEpicDetails({
            workItem,
            groupPath,
            epicType,
        });
        if (!epic) {
            this.logger.error(`Something went wrong fetching epic details for ${workItem.id}`);
            return;
        }

        if (epicType === "Authored") {
            this.#allAuthoredEpics.set(epic.id, epic);
        } else {
            this.#allAssignedEpics.set(epic.id, epic);
        }
    }

    async #fetchEpicDetails({
        workItem,
        groupPath,
        epicType,
    }: {
        workItem: EpicWorkItem;
        groupPath: string;
        epicType: "Authored" | "Assigned";
    }): Promise<EpicWithType | undefined> {
        this.logger.info(`Fetching epic details for ${workItem.id}`);

        try {
            const response = await this.client.fetchGql<EpicDetailsResponse>(epicDetailsQuery, {
                fullPath: groupPath,
                iid: workItem.iid,
            });

            const epic = response.group.epic;

            const notes = await this.#fetchEpicNotes(epic, groupPath);
            const epicWithNotes: EpicWithType = {
                ...epic,
                notes: { nodes: notes },
                epicType,
            };

            return epicWithNotes;
        } catch (error) {
            this.logger.error(`Failed to fetch epic details for ${workItem.id}: ${error}`);
        }
    }

    async #fetchEpicNotes(epic: Epic, groupPath: string): Promise<EpicNote[]> {
        this.logger.info(`Fetching epic notes for ${epic.group.id} / ${epic.id}`);
        const allNotes: EpicNote[] = [];
        let hasNextPage = true;
        let cursor: string | null = null;

        while (hasNextPage) {
            try {
                const response: EpicNotesResponse = await this.client.fetchGql<EpicNotesResponse>(epicNotesQuery, {
                    fullPath: groupPath,
                    iid: epic.iid,
                    after: cursor,
                });

                allNotes.push(...(response.group.epic.notes?.nodes ?? []));
                hasNextPage = response.group.epic.notes?.pageInfo.hasNextPage ?? false;
                cursor = response.group.epic.notes?.pageInfo.endCursor ?? null;
            } catch (error) {
                this.logger.error(`Failed to fetch notes for epic ${epic.iid}: ${error}`);
                break;
            }
        }

        return allNotes;
    }

    async #isEpicPrivate(epic: Epic): Promise<{ isPrivate: boolean; reason: string }> {
        return isEpicPrivate(
            {
                epicGroupId: epic.group.id,
                epicConfidential: epic.confidential,
            },
            this.groupInfoClient,
        );
    }
}

/**
 * Reusable method for both the ETL and the network graph.
 * TODO: Move to a shared location.
 */
export const isEpicPrivate = async (
    epic: {
        epicGroupId?: string | null;
        epicConfidential: boolean;
    },
    groupInfoClient: GroupInfoClient,
) => {
    if (epic.epicConfidential) return { isPrivate: true, reason: "confidential" };
    if (!epic.epicGroupId) return { isPrivate: true, reason: "No group" };
    const groupVisibility = await groupInfoClient.isGroupVisible(epic.epicGroupId, "gid");
    if (!groupVisibility.isVisible) {
        return { isPrivate: true, reason: "group visibility" };
    }
    return { isPrivate: false, reason: "public" };
};
