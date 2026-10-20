import type { z } from 'zod';
import { withinTheYear } from '~/shared/years';
import { wholeConnection } from '../client';
import { askedByProject, askedInBatches, BY_IID, type ProjectQuery } from '../run/batching';
import { ETLProcessor } from '../run/etl_processor';
import { EPICS, type epicsSchema, type UniqueEpic } from './epics_bucketing';
import {
  ASSIGNED_GROUPS,
  AUTHORED_GROUPS,
  answeredEpics,
  askedByAlias,
  askedByGroup,
  EPIC_BATCH,
  type Epic,
  type EpicDetailsResponse,
  type EpicNote,
  type EpicNotesResponse,
  type EpicRef,
  epicAssignedWorkItemsQuery,
  epicAuthoredQuery,
  epicDetailsQuery,
  epicNotesQuery,
  type WalkedGroups,
} from './epics_fetch';

type Role = 'Authored' | 'Assigned';

const WALKS = {
  Authored: { query: epicAuthoredQuery, atOnce: AUTHORED_GROUPS },
  Assigned: { query: epicAssignedWorkItemsQuery, atOnce: ASSIGNED_GROUPS },
} as const;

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

    const fullPaths = groups.map(({ fullPath }) => fullPath);
    const walked = await Promise.all(roles.map((role) => this.#walk(fullPaths, role)));

    // Keyed by group and iid: the work item connection calls an epic by its work item id.
    const reached = new Map<string, Reached>();
    for (const { fullPath, role, refs } of walked.flat()) {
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

  async #walk(fullPaths: string[], role: Role): Promise<{ fullPath: string; role: Role; refs: EpicRef[] }[]> {
    const { query, atOnce } = WALKS[role];
    const ask = askedByGroup(query, this.config.username);
    const firstPages = await askedInBatches(
      this.asking,
      {
        atOnce,
        ask,
        read: (groups: WalkedGroups) =>
          Object.values(groups).flatMap((group) => {
            const walked = this.reachable(group)?.walked;
            return group && walked ? [{ fullPath: group.fullPath, walked }] : [];
          }),
      },
      fullPaths,
    );

    return Promise.all(
      firstPages.map(async ({ fullPath, walked }) => {
        const refs = await this.client.completeConnection<WalkedGroups, EpicRef>(
          walked,
          query(1),
          ask([fullPath]).variables,
          (response) => this.reachable(response.group0)?.walked,
        );

        // Bounded here, not in the query as issues are: a date argument either epic root rejects fails the run.
        return { fullPath, role, refs: refs.filter(({ createdAt }) => withinTheYear(createdAt, this.config.year)) };
      }),
    );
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
