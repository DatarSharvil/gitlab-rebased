import { z } from 'zod';

export interface GroupInfoArgs {
  id: string | number;
  fullPath: string;
  visibility: 'private' | 'internal' | 'public';
  parentId: string | null;
  ipRestricted: boolean;
  shareWithGroupLock: boolean;
}

export class GroupInfo {
  readonly groupId: string;
  readonly fullPath: string;
  readonly visibility: 'private' | 'internal' | 'public';
  readonly parentId: string | null;
  readonly ipRestricted: boolean;
  /** Prevents sharing a project in this group with another group. */
  readonly shareWithGroupLock: boolean;

  constructor({ id, fullPath, visibility, parentId, ipRestricted, shareWithGroupLock }: GroupInfoArgs) {
    [this.groupId] = handleGroupGid(id);
    this.fullPath = fullPath;
    this.visibility = visibility;
    this.parentId = parentId;
    this.ipRestricted = ipRestricted;
    this.shareWithGroupLock = shareWithGroupLock;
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

export const groupDetailsSchema = z.object({
  id: z.number(),
  full_path: z.string(),
  visibility: z.enum(['private', 'internal', 'public']),
  parent_id: z.number().nullable(),
  share_with_group_lock: z.boolean().nullable(),
  // Absent without the Premium feature, null unless ranges are set, a comma-joined string when they are.
  ip_restriction_ranges: z.string().nullish(),
});

export type GroupDetails = z.infer<typeof groupDetailsSchema>;

export const toGroupInfoArgs = (groupDetails: GroupDetails): GroupInfoArgs => ({
  id: groupDetails.id,
  fullPath: groupDetails.full_path,
  visibility: groupDetails.visibility,
  parentId: groupDetails.parent_id ? `gid://gitlab/Group/${groupDetails.parent_id}` : null,
  ipRestricted: Boolean(groupDetails.ip_restriction_ranges),
  shareWithGroupLock: groupDetails.share_with_group_lock ?? false,
});
