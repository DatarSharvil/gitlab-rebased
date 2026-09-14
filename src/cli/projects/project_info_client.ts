import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { type Logger, loggableRef } from '../logger';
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

/** The three fields a caller may read of a project's group, off either of the two queries. */
const groupOf = (group: { id: string; fullPath: string; visibility: string } | undefined) =>
  group && { id: group.id, fullPath: group.fullPath, visibility: group.visibility };

/** A project as `projects(ids:)` and `project(fullPath:)` both answer for it. */
type ProjectNode = NonNullable<ProjectDetailsFullPathResponse['project']>;

/**
 * What the REST half of a lookup adds to that. `repository_access_level` is the whole of why the
 * half is still made: `Project` carries an access level for `issues`, `forking` and
 * `merge_requests` and no other feature, so nothing in the schema answers it — introspected
 * against `gitlab.com/api/graphql` on 2026-09-14. The other two are carried there, and are read
 * here anyway, so that both operands of the merge request check in `projectPublicSettings` come
 * off one transport in one spelling: GraphQL answers `ENABLED` where REST answers `enabled`.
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
   * Every project in a set, before anything asks for one of them.
   *
   * A caller holding the whole set can pay for the GraphQL half by the batch, because
   * `projects(ids:)` answers for a list of ids and every verdict afterwards reads the cache this
   * fills. The REST half is a route per project and stays one request each.
   *
   * A project this could not read is left out of the cache rather than remembered as unreadable:
   * the first verdict on it then takes the single lookup it would have taken anyway, which is the
   * one that fails closed and says so in the log.
   *
   * Which half could not read it decides what that costs. An id `projects(ids:)` drops never
   * reaches the REST route here, so the fallback is the whole of what it spends. An id it answers
   * for whose REST route then refuses has already spent that one request, and the fallback spends
   * it again: one REST request more than the single lookup alone, for a project readable over
   * GraphQL and refused over REST. Remembering the refusal instead would hold a transient one for
   * the rest of the run, against every caller rather than this one.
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

  // The two halves in order rather than at once, which is the one place here they are not. A
  // single lookup knows which project it is for and can ask both at the same time; a batch learns
  // which of its ids it got an answer for only from the first half, and asking the second half
  // for the rest would spend a REST request on every project the batch is going to leave behind —
  // the ones that then take the single lookup as well.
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

  /** One project assembled from the two halves of its lookup, cached under both of its keys. */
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

  /**
   * The `undefined` here is load-bearing in the safe direction: every privacy classification of
   * every record reaches this, and a project it cannot read is not a project it can prove public.
   */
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
