import type { z } from 'zod';
import { askedInBatches } from '../run/batching';
import { ETLProcessor } from '../run/etl_processor';
import {
  GROUP_BATCH,
  type GroupMembership,
  type GroupNode,
  type GroupsByPath,
  groupsByPathQuery,
  type UserGroupsResponse,
  userGroupsQuery,
} from './group_fetch';
import type { groupsSchema } from './group_schema';

// GitLab nests a subgroup's path under its parent's, so a full path names every ancestor.
const ancestorsOf = (fullPath: string): string[] =>
  fullPath
    .split('/')
    .slice(0, -1)
    .map((_, at, parts) => parts.slice(0, parts.length - at).join('/'));

export class GroupETLProcessor extends ETLProcessor<GroupNode[], z.infer<typeof groupsSchema>> {
  readonly takes = [] as const;

  readonly gathers = 'groups' as const;

  protected async extract(): Promise<GroupNode[]> {
    const memberships = await this.client.drainConnection<UserGroupsResponse, GroupMembership>(
      userGroupsQuery,
      { username: this.config.username },
      (response) => response.user.groupMemberships,
    );
    const held = new Map(memberships.map(({ group }) => [group.fullPath, group]));
    const ancestors = new Set([...held.keys()].flatMap(ancestorsOf).filter((fullPath) => !held.has(fullPath)));

    const answered = await askedInBatches(
      this.asking,
      {
        atOnce: GROUP_BATCH,
        ask: (fullPaths) => ({
          query: groupsByPathQuery(fullPaths.length),
          variables: Object.fromEntries(fullPaths.map((fullPath, at) => [`fullPath${at}`, fullPath])),
        }),
        read: (groups: GroupsByPath) => Object.values(groups).flatMap((group) => this.reachable(group) ?? []),
      },
      [...ancestors],
    );

    return [...held.values(), ...answered];
  }

  protected async transform(groups: GroupNode[]): Promise<z.infer<typeof groupsSchema>> {
    return { groups };
  }
}
