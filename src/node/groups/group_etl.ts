import { z } from 'zod';
import { ETLProcessor } from '../etl_processor';
import { loggableRef } from '../logger';
import { type GroupMembership, type GroupNode, type UserGroupsResponse, userGroupsQuery } from './group_fetch';
import { isGroupGid } from './group_info';

export const groupSchema = z
  .object({
    id: z.string(),
    fullPath: z.string(),
    visibility: z.enum(['public', 'private']),
  })
  .strict();

export const groupsSchema = z
  .object({
    groups: z.array(groupSchema),
  })
  .strict();

interface GroupData {
  groups: GroupNode[];
}

export class GroupETLProcessor extends ETLProcessor<GroupData, z.infer<typeof groupsSchema>> {
  protected getProcessorName(): string {
    return 'groups';
  }

  protected getSchema(): z.ZodObject {
    return groupsSchema;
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

    // Walks up the parent chain, so it recurses rather than iterating a known list.
    const fetchGroupInfo = async (input: string): Promise<void> => {
      if (processedPaths.has(input)) {
        this.logger.info(`Already processed ${loggableRef(input)}, skipping`);
        return;
      }

      const groupInfo = isGroupGid(input)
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
