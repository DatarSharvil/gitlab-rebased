import { z } from 'zod';

export interface GroupInfoArgs {
  id: string | number;
  fullPath: string;
  name: string;
  visibility: string;
  parentId: string | null;
  ipRestricted: boolean;
  shareWithGroupLock: boolean;
}

export class GroupInfo {
  #groupId: string;
  #groupIdNumber: number;
  #fullPath: string;
  #name: string;
  #visibility: 'private' | 'internal' | 'public';
  #parentId: string | null;
  #ipRestricted: boolean;
  #shareWithGroupLock: boolean;
  constructor(readonly groupInfo: GroupInfoArgs) {
    const [groupId, groupIdNumber] = this.#handleId(groupInfo.id);
    this.#groupId = groupId;
    this.#groupIdNumber = groupIdNumber;
    this.#fullPath = groupInfo.fullPath;
    this.#name = groupInfo.name;
    this.#visibility = this.#handleVisibility(groupInfo.visibility);
    this.#parentId = this.#validateGroupId(groupInfo.parentId);
    this.#ipRestricted = groupInfo.ipRestricted;
    this.#shareWithGroupLock = groupInfo.shareWithGroupLock;
  }

  get groupId(): string {
    return this.#groupId;
  }

  get groupIdNumber(): number {
    return this.#groupIdNumber;
  }

  get fullPath(): string {
    return this.#fullPath;
  }

  get name(): string {
    return this.#name;
  }

  get visibility(): 'private' | 'internal' | 'public' {
    return this.#visibility;
  }

  get parentId(): string | null {
    return this.#parentId;
  }

  /**
   * Whether the group restricts access to a set of IP ranges.
   */
  get ipRestricted(): boolean {
    return this.#ipRestricted;
  }

  /**
   * Prevent sharing a project with another group within this group.
   */
  get shareWithGroupLock(): boolean {
    return this.#shareWithGroupLock;
  }

  #handleVisibility(visibility: string): 'private' | 'internal' | 'public' {
    if (visibility === 'private') {
      return 'private';
    }
    if (visibility === 'internal') {
      return 'internal';
    }

    if (!['private', 'internal', 'public'].includes(visibility)) {
      throw new Error('Invalid visibility');
    }

    return 'public';
  }

  #handleId(id: string | number): [string, number] {
    return handleGroupGid(id);
  }

  #validateGroupId(groupId: string | null | undefined): string | null {
    if (groupId) {
      if (!groupId.startsWith('gid://gitlab/Group/')) {
        throw new Error('Invalid Group ID');
      }
      return groupId;
    }

    return null;
  }
}

export const handleGroupGid = (id: string | number): [string, number] => {
  if (typeof id === 'number') {
    return [`gid://gitlab/Group/${id}`, id];
  }

  if (typeof id === 'string') {
    if (!id.startsWith('gid://gitlab/Group/')) {
      const number = Number(id);
      const isNumber = !Number.isNaN(number);
      if (isNumber) {
        return [`gid://gitlab/Group/${number}`, number];
      }
      throw new Error('Invalid ID type');
    }
    return [id, Number(id.replace('gid://gitlab/Group/', ''))];
  }

  throw new Error('Invalid ID type');
};

export const isGroupGid = (id: string): boolean => {
  const isNumber = !Number.isNaN(Number(id));
  if (isNumber) {
    return true;
  }
  return id.startsWith('gid://gitlab/Group/');
};

/**
 * Only the fields the visibility classification reads. `GET /groups/:id` returns upwards of
 * fifty, and this schema gates publishability: every field named here that the classification
 * does not read is another way for an unrelated API change to redact a whole group's records.
 */
export const groupDetailsSchema = z.object({
  id: z.number(),
  name: z.string(),
  full_path: z.string(),
  visibility: z.enum(['private', 'internal', 'public']),
  parent_id: z.number().nullable(),
  share_with_group_lock: z.boolean().nullable(),
  // Absent unless the instance licenses `group_ip_restriction` (Premium), null unless ranges are
  // set, and a comma-joined string when they are. Never an array, and absence is not a
  // restriction — an instance without the feature has nothing to restrict access with.
  ip_restriction_ranges: z.string().nullish(),
});

export type GroupDetails = z.infer<typeof groupDetailsSchema>;

export const toGroupInfoArgs = (groupDetails: GroupDetails): GroupInfoArgs => ({
  id: groupDetails.id,
  fullPath: groupDetails.full_path,
  name: groupDetails.name,
  visibility: groupDetails.visibility,
  parentId: groupDetails.parent_id ? `gid://gitlab/Group/${groupDetails.parent_id}` : null,
  ipRestricted: Boolean(groupDetails.ip_restriction_ranges),
  shareWithGroupLock: groupDetails.share_with_group_lock ?? false,
});
