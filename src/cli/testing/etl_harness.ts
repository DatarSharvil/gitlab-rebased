import { vi } from 'vitest';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { type CallScope, UNSCOPED } from '../census';
import { GitLabApiClient, type GitLabTransport } from '../client';
import type { ETLConfig } from '../config';
import { GroupInfoClient } from '../groups/group_info_client';
import { ProjectInfoClient } from '../projects/project_info_client';
import { Gathered } from '../run/gathered';
import type { Logger } from '../run/logger';
import { silentLogger } from './silent_logger';

export const NO_CAPABILITY: RunCapabilities = {
  epics: false,
  assignedEpics: false,
  issueWeight: false,
  issueBlocking: false,
  diffStats: false,
  privateWork: false,
};

export const testConfig = (overrides: Partial<ETLConfig> = {}): ETLConfig => ({
  instanceUrl: 'https://gitlab.example.com',
  username: 'test-user',
  year: 2026,
  publicOnly: false,
  ...overrides,
});

export interface ETLDependencies {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  gathered: Gathered;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
  scope: CallScope;
  capabilities: RunCapabilities;
  batchedIssueLinks: () => Promise<boolean>;
}

export const ASKS_NOTHING: GitLabTransport = {
  gql: () => Promise.reject(new Error('unexpected GraphQL call')),
  rest: () => Promise.reject(new Error('unexpected REST call')),
};

export const liveDependencies = (
  transport: GitLabTransport | undefined,
  overrides: Partial<ETLConfig> = {},
): ETLDependencies => {
  const config = testConfig(overrides);
  const logger = silentLogger();
  const client = new GitLabApiClient(logger, transport ?? ASKS_NOTHING);
  const gathered = new Gathered();

  gathered.add('run_capabilities', EVERY_CAPABILITY);

  if (transport === undefined) {
    vi.spyOn(client, 'fetchGql').mockRejectedValue(new Error('unexpected GraphQL call in a publishability test'));
    vi.spyOn(client, 'fetchRest').mockRejectedValue(new Error('unexpected REST call in a publishability test'));
  }

  return {
    client,
    logger,
    config,
    gathered,
    projectInfoClient: new ProjectInfoClient(client, logger, config),
    groupInfoClient: new GroupInfoClient(client, logger, config),
    scope: UNSCOPED,
    capabilities: EVERY_CAPABILITY,
    batchedIssueLinks: async () => true,
  };
};

export const permissiveDependencies = (
  overrides: Partial<ETLConfig> = {},
  transport?: GitLabTransport,
): ETLDependencies => {
  const dependencies = liveDependencies(transport, overrides);

  vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
    projectPublic: true,
    mrsPublic: true,
    issuesPublic: true,
  });
  vi.spyOn(dependencies.projectInfoClient, 'prefetchProjectsByProjectId').mockResolvedValue();
  vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
    isVisible: true,
    reason: 'stubbed public in tests',
  });

  return dependencies;
};

export const withoutRetryBackoff = async <T>(work: () => Promise<T>): Promise<T> => {
  vi.useFakeTimers();
  try {
    const running = work();
    for (let attempt = 0; attempt < GitLabApiClient.MAX_ATTEMPTS; attempt++) {
      await vi.advanceTimersByTimeAsync(GitLabApiClient.MAX_DELAY_MS + GitLabApiClient.BASE_DELAY_MS);
    }
    return await running;
  } finally {
    vi.useRealTimers();
  }
};
