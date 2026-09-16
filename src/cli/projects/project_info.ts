import { loggableRef } from '../publishability/loggable_ref';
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
  description: string;
  visibility: string;
  webUrl: string;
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
  #projectId: string;

  #projectIdNumber: number;

  #fullPath: string;

  #name: string;

  #visibility: Visibility;

  #groupId: string | null;

  #group: ProjectGroup | undefined;

  #permissions: ProjectInfoArgs['permissions'];

  constructor(readonly projectInfo: ProjectInfoArgs) {
    const [projectId, projectIdNumber] = this.#handleId(projectInfo.id);
    this.#projectId = projectId;
    this.#projectIdNumber = projectIdNumber;
    this.#fullPath = projectInfo.fullPath;
    this.#name = projectInfo.name;
    this.#visibility = this.#handleVisibility(projectInfo.visibility);
    this.#groupId = this.#validateGroupId(projectInfo.groupId);
    this.#group = this.#handleGroup(projectInfo.group);
    this.#permissions = projectInfo.permissions;
  }

  get projectId(): string {
    return this.#projectId;
  }

  get projectIdNumber(): number {
    return this.#projectIdNumber;
  }

  /** `group/project`, or just `project` where there is no group. */
  get fullPath(): string {
    return this.#fullPath;
  }

  get name(): string {
    return this.#name;
  }

  get visibility(): 'private' | 'internal' | 'public' {
    return this.#visibility;
  }

  get groupId(): string | null {
    return this.#groupId;
  }

  /** The group's visibility is narrowed like the project's, because a caller reads the two to decide one thing. */
  get group(): ProjectGroup | undefined {
    return this.#group;
  }

  get permissions(): ProjectInfoArgs['permissions'] {
    return this.#permissions;
  }

  #handleGroup(group: ProjectInfoArgs['group']): ProjectGroup | undefined {
    return group && { id: group.id, fullPath: group.fullPath, visibility: this.#handleVisibility(group.visibility) };
  }

  #handleVisibility(visibility: string): Visibility {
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
    return handleProjectGid(id);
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

  throw new Error(`Invalid project id: ${loggableRef(id)}`);
};
