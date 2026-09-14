import { loggableRef } from '../logger';
import type { ProjectFeatureAccessLevel } from './project_info_fetch';

/** What a project or its group may be, narrowed from the string the API answers with. */
export type Visibility = 'private' | 'internal' | 'public';

/** The group a project is in, and nothing of it a caller deciding what to publish cannot use. */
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
  avatarUrl: string;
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

  /**
   * This is the project's global ID from the GitLab API
   *
   * It will always be in the format of `gid://gitlab/Project/<project_id>`
   */

  get projectId(): string {
    return this.#projectId;
  }

  /**
   * Global ID as a number
   */

  get projectIdNumber(): number {
    return this.#projectIdNumber;
  }

  /**
   * This is the project's full path from the GitLab API
   *
   * It will always be in the format of `group/project` or if no group is present, just `project`
   */

  get fullPath(): string {
    return this.#fullPath;
  }

  /**
   * This is the project's name from the GitLab API
   */

  get name(): string {
    return this.#name;
  }

  /**
   * This is the project's visibility from the GitLab API
   */

  get visibility(): 'private' | 'internal' | 'public' {
    return this.#visibility;
  }

  /**
   * This is the group ID from the GitLab API
   *
   * It will always be in the format of `gid://gitlab/Group/<group_id>`
   */

  get groupId(): string | null {
    return this.#groupId;
  }

  /**
   * The group the project is in, where it is in one — a project need not be. Its visibility is
   * narrowed the same way the project's is, because a caller reads the two to decide one thing.
   */
  get group(): ProjectGroup | undefined {
    return this.#group;
  }

  /**
   * Individual permissions for the project
   * We can use this to check if we should be exposing the specific data to the public
   */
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
