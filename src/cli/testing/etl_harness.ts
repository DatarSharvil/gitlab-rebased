import { vi } from 'vitest';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { type CallScope, UNSCOPED } from '../census';
import { GitLabApiClient, type GitLabTransport } from '../client';
import type { ETLConfig } from '../config';
import type { Enriched } from '../merge_request/merge_request_etl';
import type { Classifier } from '../publishability/privacy';
import { type Lookup, Verdicts } from '../publishability/verdicts';
import { Gathered } from '../run/gathered';
import { EVERYTHING_PUBLIC } from './classifier';
import { type SilentLogger, silentLogger } from './silent_logger';

export const NO_CAPABILITY: RunCapabilities = {
  epics: false,
  assignedEpics: false,
  issueWeight: false,
  issueBlocking: false,
  diffStats: false,
  privateWork: false,
  achievements: false,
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
  logger: SilentLogger;
  config: ETLConfig;
  gathered: Gathered;
  classifier: Classifier;
  lookup: Lookup;
  enriched: Enriched;
  scope: CallScope;
  capabilities: RunCapabilities;
}

export const ASKS_NOTHING: GitLabTransport = {
  gql: () => Promise.reject(new Error('unexpected GraphQL call')),
  envelope: () => Promise.reject(new Error('unexpected GraphQL call')),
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

  gathered.add('probed_capabilities', EVERY_CAPABILITY);

  if (transport === undefined) {
    vi.spyOn(client, 'fetchGql').mockRejectedValue(new Error('unexpected GraphQL call in a publishability test'));
    vi.spyOn(client, 'fetchRest').mockRejectedValue(new Error('unexpected REST call in a publishability test'));
  }

  const verdicts = new Verdicts(client, logger, config);

  return {
    client,
    logger,
    config,
    gathered,
    classifier: verdicts,
    lookup: verdicts.lookup,
    enriched: new Map(),
    scope: UNSCOPED,
    capabilities: EVERY_CAPABILITY,
  };
};

export const permissiveDependencies = (
  overrides: Partial<ETLConfig> = {},
  transport?: GitLabTransport,
): ETLDependencies => ({
  ...liveDependencies(transport, overrides),
  classifier: EVERYTHING_PUBLIC,
});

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
