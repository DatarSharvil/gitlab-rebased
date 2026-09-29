import { vi } from 'vitest';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { type CallScope, UNSCOPED } from '../census';
import { GitLabApiClient, type GitLabTransport } from '../client';
import type { ETLConfig } from '../config';
import { GroupInfoClient } from '../groups/group_info_client';
import { ProjectInfoClient } from '../projects/project_info_client';
import { Gathered } from '../run/gathered';
import type { Logger } from '../run/logger';
import { type CollectedSink, toMemory } from '../run/sink';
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
  token: 'test-token',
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
  sink: CollectedSink;
  /** Seeded with what the run probes; a suite whose processor reads a sibling seeds that too. */
  gathered: Gathered;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
  /** A suite drives one processor, so there is no second scope for a charge to be confused with. */
  scope: CallScope;
  /** What the run's own probe would have put on it, for a suite that reads one back off `takes`. */
  capabilities: RunCapabilities;
  /** The graph asks for a project's links at once wherever the run's token lets it, and here. */
  batchedIssueLinks: () => boolean;
}

export const liveDependencies = (
  transport: GitLabTransport | undefined,
  overrides: Partial<ETLConfig> = {},
): ETLDependencies => {
  const config = testConfig(overrides);
  const logger = silentLogger();
  const client = new GitLabApiClient(config.token, config.instanceUrl, logger, transport);
  const gathered = new Gathered();

  // Every processor but the probe takes this off the run, so a suite driving one alone starts with it there.
  gathered.add('run_capabilities', EVERY_CAPABILITY);

  // Refused at the client, not the transport: a refusal the transport makes is one the client sends four more times.
  if (transport === undefined) {
    vi.spyOn(client, 'fetchGql').mockRejectedValue(new Error('unexpected GraphQL call in a publishability test'));
    vi.spyOn(client, 'fetchRest').mockRejectedValue(new Error('unexpected REST call in a publishability test'));
  }

  return {
    client,
    logger,
    config,
    sink: toMemory(),
    gathered,
    // The same client the processor is given: a processor reaches the API through these as well.
    projectInfoClient: new ProjectInfoClient(client, logger, config),
    groupInfoClient: new GroupInfoClient(client, logger, config),
    scope: UNSCOPED,
    capabilities: EVERY_CAPABILITY,
    batchedIssueLinks: () => true,
  };
};

// Classifier stubbed permissive, so a suite about a transform is not also a suite about the verdict.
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
  // A stubbed classifier never reads the cache, so a processor that warms it asks for nothing here.
  vi.spyOn(dependencies.projectInfoClient, 'prefetchProjectsByProjectId').mockResolvedValue();
  vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
    isVisible: true,
    reason: 'stubbed public in tests',
  });

  return dependencies;
};

// Each retry schedules its timer only once the one before it fires, so the advance is a loop, not a single jump.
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
