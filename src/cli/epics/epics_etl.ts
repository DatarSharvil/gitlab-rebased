import { z } from 'zod';
import { A_FIELD, count, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { withinTheYear } from '~/shared/years';
import type { Bucketing } from '../publishability/buckets';
import { EPIC } from '../publishability/privacy';
import { ETLProcessor } from '../run/etl_processor';
import { oncePerKey } from '../run/once_per_key';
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
  commentCount: count,
});

const epicItemisedStatisticsSchema = z.object({
  commentCounts: listOf(
    z
      .object({
        author: text(A_FIELD),
        numberOfComments: count,
      })
      .strict(),
  ),
});

// `satisfies` runs no excess-property check through a spread.
export const publicEpicSchema = z
  .object({
    epicTypes: listOf(z.union([z.literal('Authored'), z.literal('Assigned')])),
    id: text(A_FIELD),
    groupId: text(A_FIELD),
    private: z.literal(false),
    createdAt: text(A_FIELD),
    closedAt: text(A_FIELD).nullable(),
    state: text(A_FIELD),
    ...epicAggregateStatisticsSchema.shape,
    ...epicItemisedStatisticsSchema.shape,
    // Not rendered: `network_graph_etl` and `user_details_etl` take them off the run, one to decide a node's privacy.
    confidential: z.literal(false),
    ancestors: listOf(
      z
        .object({
          id: text(A_FIELD),
        })
        .strict(),
    ),
    participantUsernames: listOf(text(A_FIELD)),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
    groupFullPath: text(A_FIELD),
    authorUsername: text(A_FIELD),
    labels: listOf(text(UNBOUNDED_TEXT)),
  })
  .strict();

export const privateEpicSchema = z
  .object({
    epicTypes: listOf(z.union([z.literal('Authored'), z.literal('Assigned')])),
    id: text(A_FIELD),
    groupId: text(A_FIELD),
    private: z.literal(true),
    createdAt: text(A_FIELD),
    closedAt: text(A_FIELD).nullable(),
    state: text(A_FIELD),
    ...epicAggregateStatisticsSchema.shape,
  })
  .strict();

export const epicsSchema = z
  .object({
    publicEpics: listOf(publicEpicSchema),
    privateEpics: listOf(privateEpicSchema),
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

type UniqueEpic = Epic & { epicTypes: ('Authored' | 'Assigned')[] };

/** The aggregate is a parameter so each bucket counts the notes once. */
const sharedFields = (epic: UniqueEpic, aggregate: z.infer<typeof epicAggregateStatisticsSchema>) => ({
  epicTypes: epic.epicTypes,
  id: epic.id,
  groupId: epic.group.id,
  createdAt: epic.createdAt,
  closedAt: epic.closedAt,
  state: epic.state,
  ...aggregate,
});

const EPICS: Bucketing<UniqueEpic, z.infer<typeof publicEpicSchema>, z.infer<typeof privateEpicSchema>> = {
  kind: EPIC,
  facts: (epic) => ({ confidential: epic.confidential, groupRef: epic.group.id }),
  subject: (epic) => `epic ${epic.id}`,
  publish: (epic) => {
    if (epic.confidential || epic.group.visibility !== 'public') return null;
    const stats = getEpicStatistics(epic);

    return {
      ...sharedFields(epic, stats.aggregate),
      ...stats.itemised,
      private: false,
      confidential: epic.confidential,
      ancestors: epic.ancestors.nodes.map((ancestor) => ({ id: ancestor.id })),
      title: epic.title,
      webUrl: epic.webUrl,
      groupFullPath: epic.group.fullPath,
      authorUsername: epic.author.username,
      participantUsernames: epic.participants.nodes.map((participant) => participant.username),
      labels: epic.labels?.nodes.map((label) => label.title) ?? [],
    };
  },
  redact: (epic) => ({ ...sharedFields(epic, getEpicStatistics(epic).aggregate), private: true }),
};

export class EpicETLProcessor extends ETLProcessor<EpicWithType[], z.infer<typeof epicsSchema>> {
  readonly takes = ['run_capabilities', 'groups'] as const;

  readonly gathers = { set: 'epics', schema: epicsSchema } as const;

  #allAuthoredEpics: Map<string, EpicWithType> = new Map();
  #allAssignedEpics: Map<string, EpicWithType> = new Map();
  /** Keyed by group and iid: the work item connection calls a shared epic by its work item id, so ids disagree. */
  #epicDetails = oncePerKey<Epic | undefined>();

  protected async extract(): Promise<EpicWithType[]> {
    const groups = this.take('groups');
    const capabilities = this.take('run_capabilities');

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
        ...(capabilities.assignedEpics ? [fetchEpics(group.fullPath, 'Assigned')] : []),
      ]),
    );

    return [...this.#allAuthoredEpics.values(), ...this.#allAssignedEpics.values()];
  }

  #uniqueEpicsWithTypes(epics: EpicWithType[]) {
    const uniqueEpics = new Map<string, UniqueEpic>();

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
    const ofTheYear: UniqueEpic[] = [];

    for (const epic of this.#uniqueEpicsWithTypes(data)) {
      // Bounded here, not in the query as issues are: a date argument either epic root rejects fails the run.
      if (!withinTheYear(epic.createdAt, this.config.year)) {
        this.logger.info(`Skipping epic ${epic.id} as it was created outside of the configured year`);
        continue;
      }
      ofTheYear.push(epic);
    }

    const { publicBucket, privateBucket } = await this.buckets(ofTheYear, EPICS);

    return {
      publicEpics: publicBucket,
      privateEpics: privateBucket,
    };
  }

  async #collectEpicDetails(ref: EpicRef, groupPath: string, epicType: 'Authored' | 'Assigned') {
    const epic = await this.#epicDetails(`${groupPath}/${ref.iid}`, () => this.#fetchEpicDetails(ref, groupPath));
    if (!epic) {
      return;
    }

    if (epicType === 'Authored') {
      this.#allAuthoredEpics.set(epic.id, { ...epic, epicType });
    } else {
      this.#allAssignedEpics.set(epic.id, { ...epic, epicType });
    }
  }

  async #fetchEpicDetails(ref: EpicRef, groupPath: string): Promise<Epic | undefined> {
    this.logger.info(`Fetching epic details for ${ref.id}`);

    const response = await this.client.fetchGql<EpicDetailsResponse>(epicDetailsQuery, {
      fullPath: groupPath,
      iid: ref.iid,
    });

    const epic = this.reachable(response.group?.epic);
    if (!epic) {
      this.logger.info(`Skipping epic ${ref.id}: its group answered with no epic`);
      return undefined;
    }

    return { ...epic, notes: { nodes: await this.#fetchEpicNotes(epic, groupPath) } };
  }

  async #fetchEpicNotes(epic: Epic, groupPath: string): Promise<EpicNote[]> {
    this.logger.info(`Fetching epic notes for ${epic.group.id} / ${epic.id}`);

    return this.client.drainConnection<EpicNotesResponse, EpicNote>(
      epicNotesQuery,
      { fullPath: groupPath, iid: epic.iid },
      (response) => this.reachable(response.group?.epic)?.notes,
    );
  }
}
