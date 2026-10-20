import { z } from 'zod';
import { A_FIELD, listOf, text } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { withinTheYear } from '~/shared/years';
import { wholeConnection } from '../client';
import type { Bucketing } from '../publishability/buckets';
import { EPIC } from '../publishability/privacy';
import { askedByProject, BY_IID, type ProjectQuery } from '../run/batching';
import {
  commentAggregateStatisticsSchema,
  commentItemisedStatisticsSchema,
  commentStatistics,
} from '../run/comment_statistics';
import { ETLProcessor } from '../run/etl_processor';
import {
  answeredEpics,
  askedByAlias,
  EPIC_BATCH,
  type Epic,
  type EpicDetailsResponse,
  type EpicNote,
  type EpicNotesResponse,
  type EpicRef,
  type EpicsResponse,
  type EpicWorkItemsResponse,
  epicAssignedWorkItemsQuery,
  epicAuthoredQuery,
  epicDetailsQuery,
  epicNotesQuery,
} from './epics_fetch';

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
    ...commentAggregateStatisticsSchema.shape,
    ...commentItemisedStatisticsSchema.shape,
    confidential: z.literal(false),
    participantUsernames: listOf(text(A_FIELD)),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
    groupFullPath: text(A_FIELD),
    authorUsername: text(A_FIELD),
    labels: listOf(text(A_FIELD)),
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
    ...commentAggregateStatisticsSchema.shape,
  })
  .strict();

export const epicsSchema = z
  .object({
    publicEpics: listOf(publicEpicSchema),
    privateEpics: listOf(privateEpicSchema),
  })
  .strict();

type Role = 'Authored' | 'Assigned';

export type UniqueEpic = Epic & { epicTypes: Role[] };

interface Reached {
  groupPath: string;
  iid: string;
  epicTypes: Role[];
}

const sharedFields = (epic: UniqueEpic, aggregate: z.infer<typeof commentAggregateStatisticsSchema>) => ({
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
    const stats = commentStatistics(epic.notes.nodes);

    return {
      ...sharedFields(epic, stats.aggregate),
      ...stats.itemised,
      private: false,
      confidential: epic.confidential,
      title: epic.title,
      webUrl: epic.webUrl,
      groupFullPath: epic.group.fullPath,
      authorUsername: epic.author.username,
      participantUsernames: epic.participants.nodes.map((participant) => participant.username),
      labels: epic.labels?.nodes.map((label) => label.title) ?? [],
    };
  },
  redact: (epic) => ({ ...sharedFields(epic, commentStatistics(epic.notes.nodes).aggregate), private: true }),
};

export class EpicETLProcessor extends ETLProcessor<UniqueEpic[], z.infer<typeof epicsSchema>> {
  readonly takes = ['run_capabilities', 'groups'] as const;

  readonly gathers = { set: 'epics', schema: epicsSchema } as const;

  protected async extract(): Promise<UniqueEpic[]> {
    const roles: Role[] = this.take('run_capabilities').assignedEpics ? ['Authored', 'Assigned'] : ['Authored'];
    const groups = this.take('groups').groups.filter(
      (group) => !this.config.publicOnly || group.visibility === 'public',
    );

    const walked = await Promise.all(
      groups.flatMap(({ fullPath }) =>
        roles.map(async (role) => ({ fullPath, role, refs: await this.#walk(fullPath, role) })),
      ),
    );

    // Keyed by group and iid: the work item connection calls an epic by its work item id.
    const reached = new Map<string, Reached>();
    for (const { fullPath, role, refs } of walked) {
      for (const { iid } of refs) {
        const key = `${fullPath} ${iid}`;
        const held = reached.get(key) ?? { groupPath: fullPath, iid, epicTypes: [] };
        held.epicTypes.push(role);
        reached.set(key, held);
      }
    }

    const answered = await askedByProject(this.asking, this.#details, reached.values());
    const epics = await Promise.all([...answered].map(([ref, epic]) => this.#withComments(ref, this.reachable(epic))));

    return epics.filter((epic) => epic !== undefined);
  }

  async #walk(fullPath: string, role: Role): Promise<EpicRef[]> {
    const variables = { fullPath, username: this.config.username };
    const refs = await (role === 'Authored'
      ? this.client.drainConnection<EpicsResponse, EpicRef>(
          epicAuthoredQuery,
          variables,
          (response) => this.reachable(response.group)?.epics,
        )
      : this.client.drainConnection<EpicWorkItemsResponse, EpicRef>(
          epicAssignedWorkItemsQuery,
          variables,
          (response) => this.reachable(response.group)?.workItems,
        ));

    // Bounded here, not in the query as issues are: a date argument either epic root rejects fails the run.
    return refs.filter(({ createdAt }) => withinTheYear(createdAt, this.config.year));
  }

  readonly #details: ProjectQuery<Reached, EpicDetailsResponse, Epic> = {
    atOnce: EPIC_BATCH,
    projectOf: ({ groupPath }) => groupPath,
    ask: askedByAlias(epicDetailsQuery),
    read: ({ group }) => group && answeredEpics(group),
    matchedBy: BY_IID,
  };

  async #withComments({ groupPath, epicTypes }: Reached, epic: Epic | undefined): Promise<UniqueEpic | undefined> {
    if (!epic) {
      return undefined;
    }

    const notes = await this.client.completeConnection<EpicNotesResponse, EpicNote>(
      epic.notes,
      epicNotesQuery,
      { fullPath: groupPath, iid: epic.iid },
      (response) => this.reachable(response.group?.epic)?.notes,
    );

    return { ...epic, epicTypes, notes: wholeConnection(notes) };
  }

  protected async transform(data: UniqueEpic[]): Promise<z.infer<typeof epicsSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(data, EPICS);

    return {
      publicEpics: publicBucket,
      privateEpics: privateBucket,
    };
  }
}
