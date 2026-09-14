import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient } from '../client';
import { Logger } from '../logger';
import { ApiRequestError } from '../request_failure';
import { askedFor } from '../testing/asked_for';
import { testConfig, withoutRetryBackoff } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { openProjects, WORLD, type WorldProject } from '../testing/world';
import { ProjectInfoClient } from './project_info_client';
import { PROJECT_BATCH, projectDetailsGidQuery } from './project_info_fetch';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
}

/**
 * The GraphQL half answering in full while the REST half refuses is the shape that makes this
 * worth a test: `visibility: 'public'` is on the record, and the settings that decide whether the
 * project's merge requests and issues are public are on the half that did not answer.
 */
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

// Injected at the transport, so the error takes the same route to the caller as a real one: the
// status sits one cause down, under the message `#fetch` gave up with.
const clientWhoseRestFails = (status: number) => {
  const config = testConfig();
  const logger = new SilentLogger();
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

  /**
   * The one fallback on this path where the wrong choice is a disclosure rather than a gap. Every
   * privacy classification of every record reaches here, so `true` by default would publish a
   * project's records on the strength of a lookup that never happened.
   */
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

  // A refusal is an answer and a server error is not, so this one has to reach the run rather
  // than being spent on a redaction nobody asked for.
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

/** The client over a world holding those projects, with every request it makes written down. */
const clientOver = (projects: WorldProject[], unreachable: string[] = [], refusesRestFor?: WorldProject) => {
  const config = testConfig({ instanceUrl: WORLD.instanceUrl });
  const logger = new SilentLogger();
  const world = gitlabDouble({ unreachable }, { ...WORLD, projects: [...WORLD.projects, ...projects] });
  // A token the GraphQL half satisfies and the REST half does not, for one project. `unreachable`
  // withholds an object from both halves at once, and the case worth a test here is the one where
  // they disagree — a granular scope covering the schema but not the route. Both spellings of the
  // project, because the batch addresses the route by id and the fallback by path.
  const refusedRefs = refusesRestFor ? [String(refusesRestFor.id), encodeURIComponent(refusesRestFor.fullPath)] : [];
  const requests = askedFor({
    gql: world.gql,
    rest: <T>(url: string, signal: AbortSignal): Promise<T> =>
      refusedRefs.some((ref) => url.endsWith(`/${ref}`))
        ? Promise.reject(new ApiRequestError('Failed to fetch REST API: 403', { status: 403 }))
        : world.rest<T>(url, signal),
  });

  return {
    projectInfoClient: new ProjectInfoClient(new GitLabApiClient(config.token, config.instanceUrl, logger, requests.transport), logger, config), // prettier-ignore
    requests,
  };
};

/**
 * The GraphQL half of a project lookup is `projects(ids:)`, which answers for a list. A caller
 * holding the whole list before it needs any one answer can pay for that half by the batch; the
 * REST half is a route per project and cannot be batched at all.
 */
describe('looking a whole set of projects up at once', () => {
  /** Two full batches of ten and a part of a third, so neither a batch of one nor a batch of all passes. */
  const PROJECTS = 25;
  const BATCHES = 3;

  // A connection answers with `first:` nodes and no more, so a batch longer than it arrives short
  // of the projects it asked for — and every one it lost fails closed as a project nothing read.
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

  // Which is the point of it: the batch is worth nothing unless the verdicts that follow read
  // what it cached, and they address a project by path where the batch addressed it by id.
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

  /**
   * `projects(ids:)` drops a project the token may not read rather than answering for it, so a
   * batch cannot say which of its ids failed closed and which were never in it. Leaving it
   * uncached is what keeps that distinction from having to be made: the first verdict on it takes
   * the single lookup it would have taken anyway, and that one fails closed.
   *
   * Which is why the batch spends nothing on it in the meantime. The REST half goes out for the
   * ids the GraphQL half answered for and no others, or a project taking the single lookup would
   * be paying for that half twice.
   */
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

  /**
   * The other way a batch can fail to read a project, and the one it is not free for. GraphQL
   * answers for the id, so the REST route has already gone out by the time it refuses — and the
   * fallback sends it again. One REST request more than the single lookup would have spent alone,
   * against a token whose scope covers the schema and not the route.
   *
   * Remembering the refusal would settle it, and would also hold a transient 403 against every
   * later caller for the rest of the run. `single_flight.ts` drops an entry on settle for that
   * reason; this leaves the same choice where that made it.
   */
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
