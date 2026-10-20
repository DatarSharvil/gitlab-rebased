import type { z } from 'zod';
import type { Lookup } from '../publishability/verdicts';
import { ETLProcessor, type ETLProcessorOptions } from '../run/etl_processor';
import { type GroupMembership, type GroupNode, type UserGroupsResponse, userGroupsQuery } from './group_fetch';
import type { groupsSchema } from './group_schema';

interface GroupData {
  groups: GroupNode[];
}

export class GroupETLProcessor extends ETLProcessor<GroupData, z.infer<typeof groupsSchema>> {
  readonly takes = [] as const;

  readonly gathers = 'groups' as const;

  readonly #lookup: Pick<Lookup, 'group'>;

  constructor(options: ETLProcessorOptions & { lookup: Pick<Lookup, 'group'> }) {
    super(options);
    this.#lookup = options.lookup;
  }

  #convertVisibility(visibility: 'public' | 'private' | 'internal'): 'public' | 'private' {
    return visibility === 'internal' ? 'private' : visibility;
  }

  protected async extract(): Promise<GroupData> {
    const allGroups = new Set<GroupNode>();
    const processedPaths = new Set<string>();

    const addGroup = (group: GroupNode) => {
      if (!processedPaths.has(group.fullPath)) {
        processedPaths.add(group.fullPath);
        allGroups.add(group);
      }
    };

    const fetchGroupInfo = async (input: string): Promise<void> => {
      if (processedPaths.has(input)) {
        this.logger.info(`Already processed ${this.logger.ref(input)}, skipping`);
        return;
      }

      const groupInfo = await this.#lookup.group(input);
      if (!groupInfo) {
        return;
      }

      addGroup({
        id: groupInfo.groupId,
        fullPath: groupInfo.fullPath,
        visibility: this.#convertVisibility(groupInfo.visibility),
      });

      if (groupInfo.parentId) {
        await fetchGroupInfo(groupInfo.parentId);
      }
    };

    const memberships = this.client.walkConnection<UserGroupsResponse, GroupMembership>(
      userGroupsQuery,
      { username: this.config.username },
      (response) => response.user.groupMemberships,
    );

    const pending: Promise<void>[] = [];
    for await (const membership of memberships) {
      pending.push(fetchGroupInfo(membership.group.fullPath));
    }

    await Promise.all(pending);

    return { groups: Array.from(allGroups) };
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
