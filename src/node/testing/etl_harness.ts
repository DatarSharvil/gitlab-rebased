import { vi } from 'vitest';
import { EVERY_CAPABILITY, type InstanceCapabilities } from '../capabilities/capabilities_etl';
import { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { GroupInfoClient } from '../groups/group_info_client';
import { Logger } from '../logger';
import { ProjectInfoClient } from '../projects/project_info_client';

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
  outputPath: 'tmp',
  projectPath: 'test-group/test-project',
  ...overrides,
});

export interface ETLDependencies {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  saveToDisk: false;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
  capabilities: InstanceCapabilities;
}

export const permissiveDependencies = (overrides: Partial<ETLConfig> = {}): ETLDependencies => {
  const config = testConfig(overrides);
  const logger = new SilentLogger();
  const client = new GitLabApiClient(config.token, config.instanceUrl, logger);

  vi.spyOn(client, 'fetchGql').mockRejectedValue(new Error('unexpected GraphQL call in a publishability test'));
  vi.spyOn(client, 'fetchRest').mockRejectedValue(new Error('unexpected REST call in a publishability test'));

  const projectInfoClient = new ProjectInfoClient(client, logger, config);
  vi.spyOn(projectInfoClient, 'projectPublicSettings').mockResolvedValue({
    projectPublic: true,
    mrsPublic: true,
    issuesPublic: true,
  });

  const groupInfoClient = new GroupInfoClient(client, logger, config);
  vi.spyOn(groupInfoClient, 'isGroupVisible').mockResolvedValue({
    isVisible: true,
    reason: 'stubbed public in tests',
  });

  return {
    client,
    logger,
    config,
    saveToDisk: false,
    projectInfoClient,
    groupInfoClient,
    capabilities: EVERY_CAPABILITY,
  };
};

export const collectStrings = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(collectStrings);
  }
  if (value !== null && typeof value === 'object') {
    return Object.values(value).flatMap(collectStrings);
  }
  return [];
};
