import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type TokenAuth } from '../client';
import { ApiRequestError } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { testConfig, withoutRetryBackoff } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { openProjects, WORLD, type WorldProject } from '../testing/world';
import { ProjectInfoClient } from './project_info_client';
import { PROJECT_BATCH } from './project_info_fetch';

/** `visibility` is on the GraphQL half; the settings that decide what is public are on the half that refuses. */
const projectIsPublic = {
  project: {
    id: 'gid://gitlab/Project/1',
    name: 'Internal Project',
    description: '',
    visibility: 'public',
    webUrl: 'https://gitlab.example.com/closed-group/internal-project',
    fullPath: 'closed-group/internal-project',
  },
};

const clientWhoseRestFails = (status: number) => {
  const config = testConfig();
  const logger = silentLogger();
  const api = new GitLabApiClient(config.token, config.instanceUrl, logger, {
    gql: <T>(): Promise<T> => Promise.resolve(projectIsPublic as T),
    rest: () => Promise.reject(new ApiRequestError(`Failed to fetch REST API: ${status}`, { status })),
  });

  return { projectInfoClient: new ProjectInfoClient(api, logger, config), api };
};

describe('projectPublicSettings on a project the token cannot read', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it.each([[403, { refused: 1, notFound: 0, absent: 0 }]])(
    'is not provably public on a %i, so nothing is published from it',
    async (status, counts) => {
      const { projectInfoClient, api } = clientWhoseRestFails(status);

      await expect(projectInfoClient.projectPublicSettings('closed-group/internal-project')).resolves.toEqual({
        projectPublic: false,
        mrsPublic: false,
        issuesPublic: false,
      });
      expect(api.unreachable.drain()).toEqual(counts);
    },
  );

  it('fails the run on a server error rather than redacting over it', async () => {
    const { projectInfoClient } = clientWhoseRestFails(500);

    await withoutRetryBackoff(() =>
      expect(projectInfoClient.projectPublicSettings('closed-group/internal-project')).rejects.toThrow(
        /after 5 attempts/,
      ),
    );
  });
});

const someProjects = (count: number) => openProjects(count, 'batched');

const clientOver = (projects: WorldProject[], unreachable: string[] = [], refusesRestFor?: WorldProject) => {
  const config = testConfig({ instanceUrl: WORLD.instanceUrl });
  const logger = silentLogger();
  const world = gitlabDouble({ unreachable }, { ...WORLD, projects: [...WORLD.projects, ...projects] });
  const refusedRefs = refusesRestFor ? [String(refusesRestFor.id), encodeURIComponent(refusesRestFor.fullPath)] : [];
  const requests = askedFor({
    gql: world.gql,
    rest: <T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T> =>
      refusedRefs.some((ref) => url.endsWith(`/${ref}`))
        ? Promise.reject(new ApiRequestError('Failed to fetch REST API: 403', { status: 403 }))
        : world.rest<T>(url, signal, auth),
  });

  return {
    projectInfoClient: new ProjectInfoClient(
      new GitLabApiClient(config.token, config.instanceUrl, logger, requests.transport),
      logger,
      config,
    ),
    requests,
  };
};

/** `projects(ids:)` answers for a list, so the GraphQL half batches; the REST half is a route per project. */
describe('looking a whole set of projects up at once', () => {
  const PROJECTS = 25;
  const BATCHES = 3;

  it('spends one GraphQL request per batch and one REST request per project', async () => {
    const projects = someProjects(PROJECTS);
    const { projectInfoClient, requests } = clientOver(projects);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));

    expect(requests.documents).toHaveLength(BATCHES);
    expect(requests.urls).toHaveLength(PROJECTS);
  });

  it('answers a later lookup by path out of what the batch already holds', async () => {
    const projects = someProjects(PROJECTS);
    const { projectInfoClient, requests } = clientOver(projects);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));
    requests.documents.length = 0;
    requests.urls.length = 0;

    await expect(projectInfoClient.projectPublicSettings(projects[0].fullPath)).resolves.toMatchObject({
      projectPublic: true,
    });
    expect([...requests.documents, ...requests.urls]).toEqual([]);
  });

  it('asks for nothing it has already been asked for', async () => {
    const projects = someProjects(PROJECTS);
    const { projectInfoClient, requests } = clientOver(projects);
    const gids = projects.map((project) => project.gid);

    await projectInfoClient.prefetchProjectsByProjectId(gids);
    requests.documents.length = 0;

    await projectInfoClient.prefetchProjectsByProjectId([...gids, ...gids]);

    expect(requests.documents).toEqual([]);
  });

  it('remembers a project the batch could not read, and fails it closed without asking again', async () => {
    const projects = someProjects(PROJECT_BATCH);
    const withheld = projects[0];
    const { projectInfoClient, requests } = clientOver(projects, [
      `project:${withheld.fullPath}`,
      `project:${withheld.id}`,
    ]);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));

    expect(requests.urls).toHaveLength(projects.length - 1);

    requests.documents.length = 0;
    requests.urls.length = 0;
    await expect(projectInfoClient.getProjectInfoByProjectId(withheld.id)).resolves.toBeUndefined();
    await expect(projectInfoClient.projectPublicSettings(withheld.fullPath, withheld.gid)).resolves.toMatchObject({
      projectPublic: false,
    });
    expect([...requests.documents, ...requests.urls]).toEqual([]);
  });

  it('asks nothing more by path for a project GraphQL could read and REST could not', async () => {
    const projects = someProjects(PROJECT_BATCH);
    const refused = projects[0];
    const { projectInfoClient, requests } = clientOver(projects, [], refused);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));

    expect(requests.urls).toHaveLength(PROJECT_BATCH);

    requests.documents.length = 0;
    requests.urls.length = 0;
    await expect(projectInfoClient.projectPublicSettings(refused.fullPath)).resolves.toMatchObject({
      projectPublic: false,
    });
    expect([...requests.documents, ...requests.urls]).toEqual([]);
  });
});

describe('looking one project up', () => {
  const withheld = openProjects(1, 'withheld')[0];
  const unreadable = [`project:${withheld.fullPath}`, `project:${withheld.id}`];

  it('asks once about a project it could not read, however often and by whichever of id or path', async () => {
    const { projectInfoClient, requests } = clientOver([withheld], unreadable);

    await expect(projectInfoClient.getProjectInfoByProjectId(withheld.gid)).resolves.toBeUndefined();
    await expect(projectInfoClient.getProjectInfoByProjectId(withheld.id)).resolves.toBeUndefined();
    await expect(projectInfoClient.projectPublicSettings(withheld.fullPath, withheld.gid)).resolves.toMatchObject({
      projectPublic: false,
    });

    expect(requests.documents).toHaveLength(1);
    expect(requests.urls).toHaveLength(1);
  });

  it('asks once about a project asked for by id and by path at the same time', async () => {
    const [project] = someProjects(1);
    const { projectInfoClient, requests } = clientOver([project]);

    await Promise.all([
      projectInfoClient.getProjectInfoByProjectId(project.gid),
      projectInfoClient.projectPublicSettings(project.fullPath, project.gid),
    ]);

    expect(requests.documents).toHaveLength(1);
    expect(requests.urls).toHaveLength(1);
  });

  it('fails closed where the project held for an id is at another path than the one asked about', async () => {
    const [held, elsewhere] = someProjects(2);
    const { projectInfoClient } = clientOver([held, elsewhere]);

    await projectInfoClient.getProjectInfoByProjectId(held.gid);

    await expect(projectInfoClient.projectPublicSettings(elsewhere.fullPath, held.gid)).resolves.toMatchObject({
      projectPublic: false,
    });
  });

  it('asks once about a project it could not read by path alone', async () => {
    const { projectInfoClient, requests } = clientOver([withheld], unreadable);

    await projectInfoClient.projectPublicSettings(withheld.fullPath);
    await projectInfoClient.projectPublicSettings(withheld.fullPath);

    expect(requests.documents).toHaveLength(1);
    expect(requests.urls).toHaveLength(1);
  });
});
