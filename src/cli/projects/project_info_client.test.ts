import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type TokenAuth } from '../client';
import { ApiRequestError } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { testConfig, withoutRetryBackoff } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { openProjects, WORLD, type WorldProject } from '../testing/world';
import { ProjectInfoClient } from './project_info_client';
import { PROJECT_BATCH, projectDetailsGidQuery } from './project_info_fetch';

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

// Injected at the transport, so the status sits one cause down, under the message `#fetch` gave up with.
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

  /** `true` by default would publish a project's records on the strength of a lookup that never happened. */
  it.each([
    [403, { refused: 1, notFound: 0, absent: 0 }],
    [404, { refused: 0, notFound: 1, absent: 0 }],
  ])('is not provably public on a %i, so nothing is published from it', async (status, counts) => {
    const { projectInfoClient, api } = clientWhoseRestFails(status);

    await expect(projectInfoClient.projectPublicSettings('closed-group/internal-project', 'fullPath')).resolves.toEqual(
      {
        projectPublic: false,
        mrsPublic: false,
        issuesPublic: false,
      },
    );
    expect(api.unreachable.drain()).toEqual(counts);
  });

  it('answers the same by project id as by path', async () => {
    const { projectInfoClient } = clientWhoseRestFails(403);

    await expect(projectInfoClient.projectPublicSettings('gid://gitlab/Project/1', 'gid')).resolves.toMatchObject({
      projectPublic: false,
    });
  });

  // A refusal is an answer and a server error is not, so this one has to reach the run.
  it('fails the run on a server error rather than redacting over it', async () => {
    const { projectInfoClient } = clientWhoseRestFails(500);

    await withoutRetryBackoff(() =>
      expect(projectInfoClient.projectPublicSettings('closed-group/internal-project', 'fullPath')).rejects.toThrow(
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
  /** Two full batches and a part of a third, so neither a batch of one nor a batch of all passes. */
  const PROJECTS = 25;
  const BATCHES = 3;

  // A batch longer than `first:` arrives short, and every project it lost fails closed as one nothing read.
  it('asks for no more ids than the query it sends has room for', () => {
    expect(projectDetailsGidQuery).toContain(`first: ${PROJECT_BATCH}`);
  });

  it('spends one GraphQL request per batch and one REST request per project', async () => {
    const projects = someProjects(PROJECTS);
    const { projectInfoClient, requests } = clientOver(projects);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));

    expect(requests.documents).toHaveLength(BATCHES);
    expect(requests.urls).toHaveLength(PROJECTS);
  });

  // The verdicts that follow address a project by path where the batch addressed it by id.
  it('answers a later lookup by path out of what the batch already holds', async () => {
    const projects = someProjects(PROJECTS);
    const { projectInfoClient, requests } = clientOver(projects);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));
    requests.documents.length = 0;
    requests.urls.length = 0;

    await expect(projectInfoClient.projectPublicSettings(projects[0].fullPath, 'fullPath')).resolves.toMatchObject({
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

  /** `projects(ids:)` drops a project the token may not read, so a batch cannot say which of its ids failed closed. */
  it('leaves a project it could not read to the single lookup that fails closed', async () => {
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
    await expect(projectInfoClient.projectPublicSettings(withheld.fullPath, 'fullPath')).resolves.toMatchObject({
      projectPublic: false,
    });
    expect(requests.documents).toHaveLength(1);
    expect(requests.urls).toHaveLength(1);
  });

  it('pays the REST half twice for a project GraphQL could read and REST could not', async () => {
    const projects = someProjects(PROJECT_BATCH);
    const refused = projects[0];
    const { projectInfoClient, requests } = clientOver(projects, [], refused);

    await projectInfoClient.prefetchProjectsByProjectId(projects.map((project) => project.gid));

    expect(requests.urls).toHaveLength(PROJECT_BATCH);

    requests.documents.length = 0;
    requests.urls.length = 0;
    await expect(projectInfoClient.projectPublicSettings(refused.fullPath, 'fullPath')).resolves.toMatchObject({
      projectPublic: false,
    });
    expect(requests.documents).toHaveLength(1);
    expect(requests.urls).toHaveLength(1);
  });
});
