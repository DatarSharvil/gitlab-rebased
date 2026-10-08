import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { inBatches } from '../run/batching';
import type { Logger } from '../run/logger';
import { type LookedUp, oncePerRecord } from '../run/once_per_record';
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

type ProjectNode = NonNullable<ProjectDetailsFullPathResponse['project']>;

/** `repository_access_level` is why the REST half is made: nothing in the GraphQL schema answers it (2026-09-14). */
type ProjectDetails = {
  permissions: Pick<
    ProjectDetailsFetch,
    'merge_requests_access_level' | 'issues_access_level' | 'repository_access_level'
  >;
};

const NOT_FOUND: LookedUp<ProjectInfo> = { found: undefined, knownAs: [] };

export class ProjectInfoClient {
  #projects = oncePerRecord<ProjectInfo>();

  constructor(
    private readonly client: GitLabApiClient,
    private readonly logger: Logger,
    private readonly config: ETLConfig,
  ) {}

  async getProjectInfoByProjectId(projectId: string | number): Promise<ProjectInfo | undefined> {
    const [gid] = handleProjectGid(projectId);

    return this.#projects.lookUp(gid, () => this.#fetchProjectInfoByProjectId(gid, projectId));
  }

  async #fetchProjectInfoByProjectId(gid: string, projectId: string | number): Promise<LookedUp<ProjectInfo>> {
    this.logger.safe(`Fetching project info for ${projectId}`);
    const [fetchedProjectInfo, projectDetails] = await Promise.all([
      this.client.fetchGql<ProjectDetailsGidResponse>(projectDetailsGidQuery, {
        gid: [gid],
      } satisfies projectDetailsGidQueryVariables),
      this.fetchProjectDetails(gid, 'gid'),
    ]);

    return this.#lookedUp(fetchedProjectInfo.projects?.nodes?.[0], projectDetails, projectId);
  }

  async prefetchProjectsByProjectId(projectIds: readonly (string | number)[]): Promise<void> {
    const wanted = [...new Set(projectIds.map((projectId) => handleProjectGid(projectId)[0]))].filter(
      (gid) => !this.#projects.has(gid),
    );

    await Promise.all(
      inBatches(wanted, PROJECT_BATCH).flatMap((gids) => {
        const answered = this.#fetchBatch(gids);
        return gids.map((gid) =>
          this.#projects.lookUp(gid, async () => (await answered).get(gid) ?? this.#absent(gid)),
        );
      }),
    );
  }

  async #fetchBatch(gids: string[]): Promise<Map<string, LookedUp<ProjectInfo>>> {
    this.logger.safe(`Fetching project info for ${gids.length} projects`);
    const parts = await this.client.askInHalves(gids, async (part) => {
      const fetchedProjectInfo = await this.client.fetchGql<ProjectDetailsGidResponse>(projectDetailsGidQuery, {
        gid: [...part],
      } satisfies projectDetailsGidQueryVariables);
      return fetchedProjectInfo.projects?.nodes ?? [];
    });

    const nodes = parts.flat();
    const details = await Promise.all(nodes.map((node) => this.fetchProjectDetails(node.id, 'gid')));

    return new Map(
      nodes.map(
        (node, index) => [handleProjectGid(node.id)[0], this.#lookedUp(node, details[index], node.id)] as const,
      ),
    );
  }

  /** `projects(ids:)` leaves out a project the token may not read, and says nothing of it. */
  #absent(gid: string): LookedUp<ProjectInfo> {
    this.client.unreachable.record('absent');
    return this.#lookedUp(undefined, undefined, gid);
  }

  #lookedUp(
    node: ProjectNode | undefined,
    projectDetails: ProjectDetails | undefined,
    asked: string | number,
  ): LookedUp<ProjectInfo> {
    if (!node || !projectDetails) {
      this.logger.error(`Project not found: ${this.logger.ref(asked)}`);
      return node ? { found: undefined, knownAs: [handleProjectGid(node.id)[0], node.fullPath] } : NOT_FOUND;
    }

    const found = new ProjectInfo({
      ...node,
      groupId: node.group?.id ?? null,
      group: groupOf(node.group),
      permissions: projectDetails.permissions,
    });
    return { found, knownAs: [found.projectId, found.fullPath] };
  }

  async getProjectInfoByFullPath(fullPath: string, projectId?: string | number): Promise<ProjectInfo | undefined> {
    const [gid] = projectId === undefined ? [] : handleProjectGid(projectId);
    if (gid === undefined || !this.#projects.has(gid)) {
      return this.#projects.lookUp(fullPath, () => this.#fetchProjectInfoByFullPath(fullPath));
    }

    const found = await this.getProjectInfoByProjectId(gid);
    if (found !== undefined && found.fullPath !== fullPath) {
      this.logger.error(`Project ${this.logger.ref(gid)} is not at ${this.logger.ref(fullPath)}`);
      return undefined;
    }
    return found;
  }

  async #fetchProjectInfoByFullPath(fullPath: string): Promise<LookedUp<ProjectInfo>> {
    this.logger.safe(`Fetching project info for ${fullPath}`);
    const [fetchedProjectInfo, projectDetails] = await Promise.all([
      this.client.fetchGql<ProjectDetailsFullPathResponse>(projectDetailsFullPathQuery, {
        fullPath,
      } satisfies projectDetailsFullPathQueryVariables),
      this.fetchProjectDetails(fullPath, 'fullPath'),
    ]);

    return this.#lookedUp(fetchedProjectInfo.project, projectDetails, fullPath);
  }

  async fetchProjectDetails(input: string, type: 'fullPath' | 'gid'): Promise<ProjectDetails | undefined> {
    const urlEncoded = type === 'fullPath' ? encodeURIComponent(input) : handleProjectGid(input)[1];
    const projectDetails = await this.client.fetchRestIfReachable<ProjectDetailsFetch>(
      `${this.config.instanceUrl}/api/v4/projects/${urlEncoded}`,
    );

    if (projectDetails === undefined) {
      this.logger.error(`Project could not be read: ${this.logger.ref(input)}`);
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

  async projectPublicSettings(
    fullPath: string,
    projectId?: string | number,
  ): Promise<{
    projectPublic: boolean;
    mrsPublic: boolean;
    issuesPublic: boolean;
  }> {
    const projectInfo = await this.getProjectInfoByFullPath(fullPath, projectId);

    if (!projectInfo) {
      this.logger.error(`Project not found: ${this.logger.ref(fullPath)}`);
    }
    if (projectInfo?.visibility !== 'public') {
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
