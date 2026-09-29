import type { ProjectFeatureAccessLevel } from './project_info_fetch';

export type Visibility = 'private' | 'internal' | 'public';

export interface ProjectGroup {
  id: string;
  fullPath: string;
  visibility: Visibility;
}

type ProjectInfoArgs = {
  id: string | number;
  fullPath: string;
  name: string;
  visibility: string;
  groupId: string | null;
  group?: {
    id: string;
    fullPath: string;
    visibility: string;
  };
  permissions: {
    merge_requests_access_level: ProjectFeatureAccessLevel;
    issues_access_level: ProjectFeatureAccessLevel;
    repository_access_level: ProjectFeatureAccessLevel;
  };
};

export class ProjectInfo {
  readonly projectId: string;
  readonly fullPath: string;
  readonly name: string;
  readonly visibility: Visibility;
  readonly groupId: string | null;
  readonly group: ProjectGroup | undefined;
  readonly permissions: ProjectInfoArgs['permissions'];

  constructor({ id, fullPath, name, visibility, groupId, group, permissions }: ProjectInfoArgs) {
    [this.projectId] = handleProjectGid(id);
    this.fullPath = fullPath;
    this.name = name;
    this.visibility = narrowedVisibility(visibility);
    this.groupId = validGroupId(groupId);
    this.group = group && { id: group.id, fullPath: group.fullPath, visibility: narrowedVisibility(group.visibility) };
    this.permissions = permissions;
  }
}

const narrowedVisibility = (visibility: string): Visibility => {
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
};

const validGroupId = (groupId: string | null | undefined): string | null => {
  if (groupId) {
    if (!groupId.startsWith('gid://gitlab/Group/')) {
      throw new Error('Invalid Group ID');
    }
    return groupId;
  }

  return null;
};

export const handleProjectGid = (id: string | number): [string, number] => {
  if (typeof id === 'number') {
    return [`gid://gitlab/Project/${id}`, id];
  }

  if (id.startsWith('gid://gitlab/Project/')) {
    return [id, Number(id.replace('gid://gitlab/Project/', ''))];
  }

  const parsed = Number(id);
  if (id.trim() !== '' && Number.isInteger(parsed)) {
    return [`gid://gitlab/Project/${parsed}`, parsed];
  }

  throw new Error('Invalid project id: neither a number nor a project gid');
};
