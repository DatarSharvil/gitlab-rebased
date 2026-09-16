import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import type { Logger } from '../logger';
import { loggableRef } from '../publishability/loggable_ref';
import { singleFlight } from '../single_flight';
import { handleProjectGid, ProjectInfo } from './project_info';
import {
  PROJECT_BATCH,
  type ProjectDetailsFetch,
  type ProjectDetailsFullPathResponse,
  type ProjectDetailsGidResponse,
  projectDetailsFullPathQuery,
  type projectDetailsFullPathQueryVariables,
  projectDetailsGidQuery,
  type projectDetailsGidQueryVariables,
} from './project_info_fetch';

const groupOf = (group: { id: string; fullPath: string; visibility: string } | undefined) =>
  group && { id: group.id, fullPath: group.fullPath, visibility: group.visibility };

/** A project as `projects(ids:)` and `project(fullPath:)` both answer for it. */
type ProjectNode = NonNullable<ProjectDetailsFullPathResponse['project']>;

/**
 * `repository_access_level` is why the REST half is made: nothing in the GraphQL schema answers it (2026-09-14).
 * The other two are read here too, so one spelling reaches the merge request check: `ENABLED` vs `enabled`.
 */
type ProjectDetails = {
  permissions: Pick<
    ProjectDetailsFetch,
    'merge_requests_access_level' | 'issues_access_level' | 'repository_access_level'
  >;
};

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

    return this.#remember(fetchedProjectInfo.projects.nodes[0], projectDetails);
  }

  /**
   * Left out rather than remembered as unreadable: the first verdict on it then takes the lookup that fails closed.
   * Remembering the refusal would hold a transient one for the rest of the run, against every caller.
   */
  async prefetchProjectsByProjectId(projectIds: readonly (string | number)[]): Promise<void> {
    const wanted = [...new Set(projectIds.map((projectId) => handleProjectGid(projectId)[0]))].filter(
      (gid) => !this.#projectIdToProjectInfo.has(gid),
    );

    const batches: string[][] = [];
    for (let index = 0; index < wanted.length; index += PROJECT_BATCH) {
      batches.push(wanted.slice(index, index + PROJECT_BATCH));
    }

    await Promise.all(batches.map((batch) => this.#prefetchBatch(batch)));
  }

  // The two halves in order, not at once: a batch learns which ids it got an answer for only from the first.
  async #prefetchBatch(gids: string[]): Promise<void> {
    this.logger.safe(`Fetching project info for ${gids.length} projects`);
    const fetchedProjectInfo = await this.client.fetchGql<ProjectDetailsGidResponse>(projectDetailsGidQuery, {
      gid: gids,
    } satisfies projectDetailsGidQueryVariables);

    const nodes = fetchedProjectInfo.projects?.nodes ?? [];
    const details = await Promise.all(nodes.map((node) => this.fetchProjectDetails(node.id, 'gid')));

    nodes.forEach((node, index) => {
      const projectDetails = details[index];
      if (projectDetails) {
        this.#remember(node, projectDetails);
      }
    });
  }

  #remember(node: ProjectNode, { permissions }: ProjectDetails): ProjectInfo {
    const projectInfo = new ProjectInfo({
      ...node,
      groupId: node.group?.id ?? null,
      group: groupOf(node.group),
      permissions: {
        merge_requests_access_level: permissions.merge_requests_access_level,
        issues_access_level: permissions.issues_access_level,
        repository_access_level: permissions.repository_access_level,
      },
    });
    this.#setProjectInfo({ projectId: node.id, fullPath: node.fullPath, projectInfo });
    return projectInfo;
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

    return this.#remember(fetchedProjectInfo.project, projectDetails);
  }

  /** The `undefined` is load-bearing: a project this cannot read is not a project it can prove public. */
  async fetchProjectDetails(input: string, type: 'fullPath' | 'gid'): Promise<ProjectDetails | undefined> {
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
