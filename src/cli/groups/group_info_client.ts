import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { type Logger, loggableRef } from '../logger';
import { singleFlight } from '../single_flight';
import { type GroupDetails, GroupInfo, groupDetailsSchema, handleGroupGid, toGroupInfoArgs } from './group_info';

/**
 * The type, never the value. An issue with no path is the whole response failing to be an object,
 * where there is no field to name and the type is the entire diagnosis.
 */
const jsonType = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  return Array.isArray(value) ? 'array' : typeof value;
};

export class GroupInfoClient {
  #fetching = singleFlight<GroupInfo | undefined>();

  #groupIdToGroupInfo: Map<string, GroupInfo> = new Map();
  #groupFullPathToGroupInfo: Map<string, GroupInfo> = new Map();

  constructor(
    private readonly client: GitLabApiClient,
    private readonly logger: Logger,
    private readonly config: ETLConfig,
  ) {}

  async getGroupInfoByGroupId(groupId: string | number): Promise<GroupInfo | undefined> {
    const [gid] = handleGroupGid(groupId);

    const groupInfo = this.#groupIdToGroupInfo.get(gid);
    if (groupInfo) {
      return groupInfo;
    }

    return this.#fetching(gid, () => this.#fetchGroupInfoByGroupId(gid));
  }

  async #fetchGroupInfoByGroupId(gid: string): Promise<GroupInfo | undefined> {
    this.logger.safe(`Fetching group info for ${gid}`);
    const groupDetails = await this.fetchGroupDetails(gid, 'gid');

    if (!groupDetails) {
      this.logger.error(`Group not found: ${loggableRef(gid)}`);
      return undefined;
    }

    const newInfo = new GroupInfo(toGroupInfoArgs(groupDetails));

    this.#setGroupInfo({ groupId: gid, fullPath: groupDetails.full_path, groupInfo: newInfo });

    // If there's a parent, fetch it recursively
    if (groupDetails.parent_id) {
      await this.getGroupInfoByGroupId(groupDetails.parent_id);
    }

    return newInfo;
  }

  async getGroupInfoByFullPath(fullPath: string): Promise<GroupInfo | undefined> {
    const groupInfo = this.#groupFullPathToGroupInfo.get(fullPath);
    if (groupInfo) {
      return groupInfo;
    }

    return this.#fetching(fullPath, () => this.#fetchGroupInfoByFullPath(fullPath));
  }

  async #fetchGroupInfoByFullPath(fullPath: string): Promise<GroupInfo | undefined> {
    this.logger.safe(`Fetching group info for ${fullPath}`);
    const groupDetails = await this.fetchGroupDetails(fullPath, 'fullPath');

    if (!groupDetails) {
      this.logger.error(`Group not found: ${loggableRef(fullPath)}`);
      return undefined;
    }

    const newInfo = new GroupInfo(toGroupInfoArgs(groupDetails));

    this.#setGroupInfo({
      groupId: `gid://gitlab/Group/${groupDetails.id}`,
      fullPath: groupDetails.full_path,
      groupInfo: newInfo,
    });

    if (groupDetails.parent_id) {
      this.logger.safe(`Fetching parent group info for ${groupDetails.parent_id}`);
      await this.getGroupInfoByGroupId(groupDetails.parent_id);
    }

    return newInfo;
  }

  /**
   * The whole of a group lookup, and REST for `ip_restriction_ranges` alone: GraphQL spells it
   * nowhere, on `Group` or on any other type, introspected against `gitlab.com/api/graphql` on
   * 2026-09-14. The rest of what `groupDetailsSchema` reads is carried there as well, and still
   * comes off this answer — the route has no field selection, so splitting them across two
   * transports would buy a second request and nothing else. A granular token reaches this route
   * the same way it reaches `Group`: both declare `read_group`, and neither anything narrower.
   */
  async fetchGroupDetails(input: string, type: 'fullPath' | 'gid'): Promise<GroupDetails | undefined> {
    const urlEncoded = type === 'fullPath' ? encodeURIComponent(input) : handleGroupGid(input)[1];
    // Only a refusal answers `undefined`; everything else rethrows. A `catch` around this call
    // swallowed every failure and reported the group as not visible, so a transient 500 redacted a
    // record silently — the one place on the retry path where a 5xx never reached the classifier.
    const response = await this.client.fetchRestIfReachable<unknown>(
      `${this.config.instanceUrl}/api/v4/groups/${urlEncoded}`,
    );
    if (response === undefined) {
      this.logger.error(`Group could not be read: ${loggableRef(input)}`);
      return undefined;
    }

    const parsed = groupDetailsSchema.safeParse(response);
    if (!parsed.success) {
      // Field names only. The response carries a third party's group configuration, and this
      // message reaches a public CI job log.
      const fields = parsed.error.issues
        .map((issue) => issue.path.join('.') || `not an object, but ${jsonType(response)}`)
        .join(', ');
      this.logger.error(`Group details did not match the expected shape for ${loggableRef(input)}: ${fields}`);
      return undefined;
    }

    return parsed.data;
  }

  async isGroupVisible(
    input: string | number,
    type: 'fullPath' | 'gid',
  ): Promise<{ isVisible: boolean; reason: string }> {
    const groupInfo =
      type === 'fullPath' && typeof input === 'string'
        ? await this.getGroupInfoByFullPath(input)
        : await this.getGroupInfoByGroupId(input);

    if (!groupInfo) {
      this.logger.error(`Group not found: ${loggableRef(input)}`);
      return { isVisible: false, reason: 'Group not found' };
    }

    if (groupInfo.ipRestricted) {
      return { isVisible: false, reason: 'Group restricts access by IP range' };
    }

    if (groupInfo.shareWithGroupLock) {
      return { isVisible: false, reason: 'Share with group lock is true' };
    }

    if (groupInfo.visibility !== 'public') {
      return { isVisible: false, reason: 'Group is not public' };
    }

    // If there's a parent, check its visibility and IP restrictions recursively
    if (groupInfo.parentId) {
      return this.isGroupVisible(groupInfo.parentId, 'gid');
    }

    return { isVisible: true, reason: 'Group is public' };
  }

  #setGroupInfo({ groupId, fullPath, groupInfo }: { groupId: string; fullPath: string; groupInfo: GroupInfo }) {
    const [gid] = handleGroupGid(groupId);
    this.#groupIdToGroupInfo.set(gid, groupInfo);
    this.#groupFullPathToGroupInfo.set(fullPath, groupInfo);
  }
}
