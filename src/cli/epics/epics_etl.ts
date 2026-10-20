import type { z } from 'zod';
import { withinTheYear } from '~/shared/years';
import { wholeConnection } from '../client';
import { askedByProject, BY_IID, type ProjectQuery } from '../run/batching';
import { ETLProcessor } from '../run/etl_processor';
import { EPICS, type epicsSchema, type UniqueEpic } from './epics_bucketing';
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

type Role = 'Authored' | 'Assigned';

interface Reached {
  groupPath: string;
  iid: string;
  epicTypes: Role[];
}

export class EpicETLProcessor extends ETLProcessor<UniqueEpic[], z.infer<typeof epicsSchema>> {
  readonly takes = ['probed_capabilities', 'groups'] as const;

  readonly gathers = 'epics' as const;

  protected async extract(): Promise<UniqueEpic[]> {
    const roles: Role[] = this.take('probed_capabilities').assignedEpics ? ['Authored', 'Assigned'] : ['Authored'];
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
