import { z } from 'zod';
import type { RunCapabilities } from '../../shared/capabilities';
import { httpUrlSchema } from '../../shared/httpUrlSchema';
import { ETLProcessor, type ETLProcessorOptions } from '../etl_processor';
import { groupsSchema } from '../groups/group_etl';
import type { GroupInfoClient } from '../groups/group_info_client';
import type {
  Epic,
  EpicDetailsResponse,
  EpicNote,
  EpicNotesResponse,
  EpicRef,
  EpicsResponse,
  EpicWorkItemsResponse,
} from './epics_fetch';
import { epicAssignedWorkItemsQuery, epicAuthoredQuery, epicDetailsQuery, epicNotesQuery } from './epics_fetch';

const epicAggregateStatisticsSchema = z.object({
  commentCount: z.number(),
});

const epicItemisedStatisticsSchema = z.object({
  commentCounts: z.array(
    z
      .object({
        author: z.string(),
        numberOfComments: z.number(),
      })
      .strict(),
  ),
});

// The redacted schema declares every key it carries and shares no block with the public one. That
// is not enough to keep a key added above off a private epic: the push site below spreads a
// shared object, and `satisfies` runs no excess-property check through a spread. The test that
// parses the redacted output is what catches it.
export const publicEpicSchema = z
  .object({
    epicTypes: z.array(z.union([z.literal('Authored'), z.literal('Assigned')])),
    id: z.string(),
    groupId: z.string(),
    private: z.literal(false),
    createdAt: z.string(),
    closedAt: z.string().nullable(),
    state: z.string(),
    ...epicAggregateStatisticsSchema.shape,
    ...epicItemisedStatisticsSchema.shape,
    // Nothing renders these three. They are read back off disk: `network_graph_etl` needs
    // `confidential` to decide whether a graph node is private and `ancestors` to draw the parent
    // edge; `user_details_etl` needs `participantUsernames` to seed the collaborator profile fetch.
    confidential: z.literal(false),
    ancestors: z.array(
      z
        .object({
          id: z.string(),
        })
        .strict(),
    ),
    participantUsernames: z.array(z.string()),
    title: z.string(),
    webUrl: httpUrlSchema,
    groupFullPath: z.string(),
    authorUsername: z.string(),
    labels: z.array(z.string()),
  })
  .strict();

export const privateEpicSchema = z
  .object({
    epicTypes: z.array(z.union([z.literal('Authored'), z.literal('Assigned')])),
    id: z.string(),
    groupId: z.string(),
    private: z.literal(true),
    createdAt: z.string(),
    closedAt: z.string().nullable(),
    state: z.string(),
    ...epicAggregateStatisticsSchema.shape,
  })
  .strict();

export const epicsSchema = z
  .object({
    publicEpics: z.array(publicEpicSchema),
    privateEpics: z.array(privateEpicSchema),
  })
  .strict();

function getEpicStatistics(epic: Epic): {
  aggregate: z.infer<typeof epicAggregateStatisticsSchema>;
  itemised: z.infer<typeof epicItemisedStatisticsSchema>;
} {
  const notes = (epic.notes?.nodes ?? []).filter((note) => !note.internal);
  const commentCounts = new Map<string, number>();
  for (const note of notes) {
    const username = note.author.username;
    commentCounts.set(username, (commentCounts.get(username) || 0) + 1);
  }

  return {
    aggregate: {
      commentCount: notes.length,
    },
    itemised: {
      commentCounts: Array.from(commentCounts.entries()).map(([author, count]) => ({
        author,
        numberOfComments: count,
      })),
    },
  };
}

export type EpicWithType = Epic & {
  epicType: 'Authored' | 'Assigned';
};

export class EpicETLProcessor extends ETLProcessor<EpicWithType[], z.infer<typeof epicsSchema>> {
  readonly #capabilities: RunCapabilities;

  constructor(options: ETLProcessorOptions & { capabilities: RunCapabilities }) {
    super(options);
    this.#capabilities = options.capabilities;
  }

  protected getProcessorName(): string {
    return 'epics';
  }

  protected getSchema(): z.ZodObject {
    return epicsSchema;
  }

  #allAuthoredEpics: Map<string, EpicWithType> = new Map();
  #allAssignedEpics: Map<string, EpicWithType> = new Map();

  protected async extract(incomingData: unknown): Promise<EpicWithType[]> {
    const groups = groupsSchema.parse(incomingData);

    const fetchEpics = async (groupPath: string, epicType: 'Authored' | 'Assigned') => {
      const epics =
        epicType === 'Authored'
          ? this.client.walkConnection<EpicsResponse, EpicRef>(
              epicAuthoredQuery,
              { fullPath: groupPath, username: this.config.username },
              (response) => this.reachable(response.group)?.epics,
            )
          : this.client.walkConnection<EpicWorkItemsResponse, EpicRef>(
              epicAssignedWorkItemsQuery,
              { fullPath: groupPath, username: this.config.username },
              (response) => this.reachable(response.group)?.workItems,
            );

      const pending: Promise<void>[] = [];
      for await (const epic of epics) {
        pending.push(this.#collectEpicDetails(epic, groupPath, epicType));
      }

      await Promise.all(pending);
    };

    const publicGroups = groups.groups.filter((group) => group.visibility === 'public');

    await Promise.all(
      publicGroups.flatMap((group) => [
        fetchEpics(group.fullPath, 'Authored'),
        // Asking anyway would return an empty page indistinguishable from having none.
        ...(this.#capabilities.assignedEpics ? [fetchEpics(group.fullPath, 'Assigned')] : []),
      ]),
    );

    return [...this.#allAuthoredEpics.values(), ...this.#allAssignedEpics.values()];
  }

  #uniqueEpicsWithTypes(epics: EpicWithType[]) {
    const uniqueEpics = new Map<string, Epic & { epicTypes: ('Authored' | 'Assigned')[] }>();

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
        this.logger.info(`Skipping epic ${epic.id} as it was created or updated outside of the configured year`);
        continue;
      }
      const { isPrivate, reason } = await this.#isEpicPrivate(epic);
      const epicStats = getEpicStatistics(epic);

      const sharedProperties = {
        epicTypes: epic.epicTypes,
        id: epic.id,
        groupId: epic.group.id,
        createdAt: epic.createdAt,
        closedAt: epic.closedAt,
        state: epic.state,
        ...epicStats.aggregate,
      };

      const redact = () =>
        privateEpics.push({
          ...sharedProperties,
          private: true,
        } satisfies z.infer<typeof privateEpicSchema>);

      if (isPrivate) {
        this.logger.safe(`Marking epic ${epic.id} as private: ${reason}`);
        redact();
        continue;
      }

      if (epic.confidential || epic.group.visibility !== 'public') {
        this.logger.safe(`Marking epic ${epic.id} as private: raw visibility facts`);
        redact();
        continue;
      }

      publicEpics.push({
        ...sharedProperties,
        ...epicStats.itemised,
        private: isPrivate,
        confidential: epic.confidential,
        ancestors: epic.ancestors.nodes.map((ancestor) => ({ id: ancestor.id })),
        id: epic.id,
        title: epic.title,
        webUrl: epic.webUrl,
        groupId: epic.group.id,
        groupFullPath: epic.group.fullPath,
        authorUsername: epic.author.username,
        participantUsernames: epic.participants.nodes.map((participant) => participant.username),
        labels: epic.labels?.nodes.map((label) => label.title) ?? [],
      });
    }

    return {
      publicEpics,
      privateEpics,
    };
  }

  async #collectEpicDetails(ref: EpicRef, groupPath: string, epicType: 'Authored' | 'Assigned') {
    this.logger.info(`Fetching epic details for ${ref.id}`);

    const response = await this.client.fetchGql<EpicDetailsResponse>(epicDetailsQuery, {
      fullPath: groupPath,
      iid: ref.iid,
    });

    const epic = this.reachable(response.group?.epic);
    if (!epic) {
      this.logger.info(`Skipping epic ${ref.id}: its group answered with no epic`);
      return;
    }

    const epicWithNotes: EpicWithType = {
      ...epic,
      notes: { nodes: await this.#fetchEpicNotes(epic, groupPath) },
      epicType,
    };

    if (epicType === 'Authored') {
      this.#allAuthoredEpics.set(epic.id, epicWithNotes);
    } else {
      this.#allAssignedEpics.set(epic.id, epicWithNotes);
    }
  }

  async #fetchEpicNotes(epic: Epic, groupPath: string): Promise<EpicNote[]> {
    this.logger.info(`Fetching epic notes for ${epic.group.id} / ${epic.id}`);
    const allNotes: EpicNote[] = [];

    const notes = this.client.walkConnection<EpicNotesResponse, EpicNote>(
      epicNotesQuery,
      { fullPath: groupPath, iid: epic.iid },
      (response) => this.reachable(response.group?.epic)?.notes,
    );

    for await (const note of notes) {
      allNotes.push(note);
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
  if (epic.epicConfidential) return { isPrivate: true, reason: 'confidential' };
  if (!epic.epicGroupId) return { isPrivate: true, reason: 'No group' };
  const groupVisibility = await groupInfoClient.isGroupVisible(epic.epicGroupId, 'gid');
  if (!groupVisibility.isVisible) {
    return { isPrivate: true, reason: 'group visibility' };
  }
  return { isPrivate: false, reason: 'public' };
};
