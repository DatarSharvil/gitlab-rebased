import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient } from '../client';
import { Logger } from '../logger';
import { ApiRequestError } from '../request_failure';
import { testConfig, withoutRetryBackoff } from '../testing/etl_harness';
import { ProjectInfoClient } from './project_info_client';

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
