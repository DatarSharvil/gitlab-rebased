import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { type Logger, loggableRef } from '../logger';
import { singleFlight } from '../single_flight';
import { handleProjectGid, ProjectInfo } from './project_info';
import {
  type ProjectDetailsFetch,
  type ProjectDetailsFullPathResponse,
  type ProjectDetailsGidResponse,
  projectDetailsFullPathQuery,
  type projectDetailsFullPathQueryVariables,
  projectDetailsGidQuery,
  type projectDetailsGidQueryVariables,
} from './project_info_fetch';

/** The three fields a caller may read of a project's group, off either of the two queries. */
const groupOf = (group: { id: string; fullPath: string; visibility: string } | undefined) =>
  group && { id: group.id, fullPath: group.fullPath, visibility: group.visibility };

export class ProjectInfoClient {
  #fetching = singleFlight<ProjectInfo | undefined>();

  #projectIdToProjectInfo: Map<string, ProjectInfo> = new Map();

  #projectFullPathToProjectInfo: Map<string, ProjectInfo> = new Map();

  constructor(
    private readonly client: GitLabApiClient,
    private readonly logger: Logger,
    private readonly config: ETLConfig,
  ) {}

  async getProjectInfoByProjectId(projectId: string | number): Promise<ProjectInfo | undefined> {
    const [gid] = handleProjectGid(projectId);

    const projectInfo = this.#projectIdToProjectInfo.get(gid);
    if (projectInfo) {
      return projectInfo;
    }

    return this.#fetching(gid, () => this.#fetchProjectInfoByProjectId(gid, projectId));
  }

  async #fetchProjectInfoByProjectId(gid: string, projectId: string | number): Promise<ProjectInfo | undefined> {
    this.logger.safe(`Fetching project info for ${projectId}`);
    const [fetchedProjectInfo, projectDetails] = await Promise.all([
      this.client.fetchGql<ProjectDetailsGidResponse>(projectDetailsGidQuery, {
        gid: [gid],
      } satisfies projectDetailsGidQueryVariables),
      this.fetchProjectDetails(gid, 'gid'),
    ]);

    if (!fetchedProjectInfo.projects?.nodes?.length || !projectDetails) {
      this.logger.error(`Project not found: ${loggableRef(projectId)}`);
      return undefined;
    }

    const fullPath = fetchedProjectInfo.projects.nodes[0].fullPath;
    const newInfo = new ProjectInfo({
      ...fetchedProjectInfo.projects.nodes[0],
      id: fetchedProjectInfo.projects.nodes[0].id,
      fullPath: fetchedProjectInfo.projects.nodes[0].fullPath,
      name: fetchedProjectInfo.projects.nodes[0].name,
      description: fetchedProjectInfo.projects.nodes[0].description,
      visibility: fetchedProjectInfo.projects.nodes[0].visibility,
      groupId: fetchedProjectInfo.projects.nodes[0].group?.id ?? null,
      group: groupOf(fetchedProjectInfo.projects.nodes[0].group),
      avatarUrl: projectDetails.avatarUrl,
      permissions: {
        merge_requests_access_level: projectDetails.permissions.merge_requests_access_level,
        issues_access_level: projectDetails.permissions.issues_access_level,
        repository_access_level: projectDetails.permissions.repository_access_level,
      },
    });
    this.#setProjectInfo({ projectId: gid, fullPath, projectInfo: newInfo });
    return newInfo;
  }

  async getProjectInfoByFullPath(fullPath: string): Promise<ProjectInfo | undefined> {
    const projectInfo = this.#projectFullPathToProjectInfo.get(fullPath);
    if (projectInfo) {
      return projectInfo;
    }

    return this.#fetching(fullPath, () => this.#fetchProjectInfoByFullPath(fullPath));
  }

  async #fetchProjectInfoByFullPath(fullPath: string): Promise<ProjectInfo | undefined> {
    this.logger.safe(`Fetching project info for ${fullPath}`);
    const [fetchedProjectInfo, projectDetails] = await Promise.all([
      this.client.fetchGql<ProjectDetailsFullPathResponse>(projectDetailsFullPathQuery, {
        fullPath,
      } satisfies projectDetailsFullPathQueryVariables),
      this.fetchProjectDetails(fullPath, 'fullPath'),
    ]);

    if (!fetchedProjectInfo.project || !projectDetails) {
      this.logger.error(`Project not found: ${loggableRef(fullPath)}`);
      return undefined;
    }

    const newInfo = new ProjectInfo({
      ...fetchedProjectInfo.project,
      id: fetchedProjectInfo.project.id,
      fullPath: fetchedProjectInfo.project.fullPath,
      name: fetchedProjectInfo.project.name,
      description: fetchedProjectInfo.project.description,
      visibility: fetchedProjectInfo.project.visibility,
      groupId: fetchedProjectInfo.project.group?.id ?? null,
      group: groupOf(fetchedProjectInfo.project.group),
      avatarUrl: projectDetails.avatarUrl,
      permissions: {
        merge_requests_access_level: projectDetails.permissions.merge_requests_access_level,
        issues_access_level: projectDetails.permissions.issues_access_level,
        repository_access_level: projectDetails.permissions.repository_access_level,
      },
    });
    this.#setProjectInfo({ projectId: fetchedProjectInfo.project.id, fullPath, projectInfo: newInfo });
    return newInfo;
  }

  /**
   * The `undefined` here is load-bearing in the safe direction: every privacy classification of
   * every record reaches this, and a project it cannot read is not a project it can prove public.
   */
  async fetchProjectDetails(input: string, type: 'fullPath' | 'gid') {
    const urlEncoded = type === 'fullPath' ? encodeURIComponent(input) : handleProjectGid(input)[1];
    const projectDetails = await this.client.fetchRestIfReachable<ProjectDetailsFetch>(
      `${this.config.instanceUrl}/api/v4/projects/${urlEncoded}`,
    );

    if (projectDetails === undefined) {
      this.logger.error(`Project could not be read: ${loggableRef(input)}`);
      return undefined;
    }
    return {
      permissions: {
        merge_requests_access_level: projectDetails.merge_requests_access_level,
        issues_access_level: projectDetails.issues_access_level,
        repository_access_level: projectDetails.repository_access_level,
      },
      avatarUrl: projectDetails.avatar_url,
    };
  }

  #setProjectInfo({
    projectId,
    fullPath,
    projectInfo,
  }: {
    projectId: string;
    fullPath: string;
    projectInfo: ProjectInfo;
  }) {
    const [gid] = handleProjectGid(projectId);
    this.#projectIdToProjectInfo.set(gid, projectInfo);
    this.#projectFullPathToProjectInfo.set(fullPath, projectInfo);
  }

  async projectPublicSettings(
    input: string | number,
    type: 'fullPath' | 'gid',
  ): Promise<{
    projectPublic: boolean;
    mrsPublic: boolean;
    issuesPublic: boolean;
  }> {
    const projectInfo =
      type === 'fullPath' && typeof input === 'string'
        ? await this.getProjectInfoByFullPath(input)
        : await this.getProjectInfoByProjectId(input);

    if (!projectInfo) {
      this.logger.error(`Project not found: ${loggableRef(input)}`);
      return {
        projectPublic: false,
        mrsPublic: false,
        issuesPublic: false,
      };
    }

    if (projectInfo.visibility !== 'public') {
      return {
        projectPublic: false,
        mrsPublic: false,
        issuesPublic: false,
      };
    }

    return {
      projectPublic: true,
      mrsPublic:
        projectInfo.permissions.merge_requests_access_level === 'enabled' &&
        projectInfo.permissions.repository_access_level === 'enabled',
      issuesPublic: projectInfo.permissions.issues_access_level === 'enabled',
    };
  }
}
