import { vi } from 'vitest';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { GitLabApiClient, type GitLabTransport } from '../client';
import type { ETLConfig } from '../config';
import { GroupInfoClient } from '../groups/group_info_client';
import { Logger } from '../logger';
import { ProjectInfoClient } from '../projects/project_info_client';
import { PUBLISHED_DATA_DIR } from '../published_data';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
}

export const testConfig = (overrides: Partial<ETLConfig> = {}): ETLConfig => ({
  token: 'test-token',
  instanceUrl: 'https://gitlab.example.com',
  username: 'test-user',
  year: 2026,
  outputPath: PUBLISHED_DATA_DIR,
  ...overrides,
});

export interface ETLDependencies {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  saveToDisk: false;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
  capabilities: RunCapabilities;
  /** The graph asks for a project's links at once wherever the run's token lets it, and here. */
  batchedIssueLinks: boolean;
}

const dependenciesOver = (transport: GitLabTransport | undefined, overrides: Partial<ETLConfig>): ETLDependencies => {
  const config = testConfig(overrides);
  const logger = new SilentLogger();
  const client = new GitLabApiClient(config.token, config.instanceUrl, logger, transport);

  // No transport is no permission to reach the API at all. Refused at the client rather than at
  // the transport, because a refusal the transport makes is one the client sends four more times.
  if (transport === undefined) {
    vi.spyOn(client, 'fetchGql').mockRejectedValue(new Error('unexpected GraphQL call in a publishability test'));
    vi.spyOn(client, 'fetchRest').mockRejectedValue(new Error('unexpected REST call in a publishability test'));
  }

  return {
    client,
    logger,
    config,
    saveToDisk: false,
    // Over the same client the processor is given, because a processor reaches the API through
    // these as well as through the client itself.
    projectInfoClient: new ProjectInfoClient(client, logger, config),
    groupInfoClient: new GroupInfoClient(client, logger, config),
    capabilities: EVERY_CAPABILITY,
    batchedIssueLinks: true,
  };
};

/** Everything a processor takes, with every answer coming from the transport and nothing stubbed. */
export const liveDependencies = (transport: GitLabTransport, overrides: Partial<ETLConfig> = {}): ETLDependencies =>
  dependenciesOver(transport, overrides);

/**
 * The same, with the classifier stubbed permissive, so that a suite about a transform is not also
 * a suite about the verdict. A suite that gives no transport gets a client that refuses every
 * request besides, because a transform has nothing to ask the API for.
 */
export const permissiveDependencies = (
  overrides: Partial<ETLConfig> = {},
  transport?: GitLabTransport,
): ETLDependencies => {
  const dependencies = dependenciesOver(transport, overrides);

  vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
    projectPublic: true,
    mrsPublic: true,
    issuesPublic: true,
  });
  // Warming the cache those settings would have come out of is the same suite's business, and a
  // stubbed classifier never reads the cache: a processor that warms it asks for nothing here.
  vi.spyOn(dependencies.projectInfoClient, 'prefetchProjectsByProjectId').mockResolvedValue();
  vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
    isVisible: true,
    reason: 'stubbed public in tests',
  });

  return dependencies;
};

/**
 * Runs `work` with the retry backoff stepped over rather than waited out — five attempts of real
 * delay is fifteen seconds, past vitest's timeout. Each retry schedules its timer only once the
 * one before it fires, so the advance is a loop rather than a single jump.
 */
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
