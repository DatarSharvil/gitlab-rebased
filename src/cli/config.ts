import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { InvalidArgumentError } from 'commander';
import type { Logger } from './logger';

export interface ETLConfig {
  token: string;
  instanceUrl: string;
  username: string;
  year: number;
  outputPath: string;
  projectPath: string;
}

/**
 * Four digits with no leading zero, not any finite number: `Date.UTC` maps 0-99 onto 1900-1999,
 * so `25`, `0` and `0025` alike silently report on 1925 or 1900 instead of failing.
 */
export const parseYear = (raw: string, ciVariable?: string): number => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return new Date().getFullYear();
  }
  if (!/^[1-9]\d{3}$/.test(trimmed)) {
    const inCI = ciVariable ? ` In CI this is the ${ciVariable} variable.` : '';
    throw new InvalidArgumentError(`Give a four-digit year, for example ${new Date().getFullYear()}.${inCI}`);
  }
  return Number(trimmed);
};

/** The fields Astro inlines into the pages, which is every field this writes. */
type SiteEnvironment = Pick<ETLConfig, 'instanceUrl' | 'username' | 'year' | 'projectPath'>;

export const saveToDotEnv = async (config: SiteEnvironment, logger: Logger) => {
  logger.info('Saving config to .env file');
  let dotEnv = '';
  const envObject = {
    PUBLIC_GITLAB_INSTANCE_URL: config.instanceUrl,
    PUBLIC_GITLAB_USERNAME: config.username,
    PUBLIC_GITLAB_YEAR: config.year,
    PUBLIC_GITLAB_PROJECT_PATH: config.projectPath,
    PUBLIC_LAST_RUN_DATE: new Date().toISOString(),
  };
  for (const [key, value] of Object.entries(envObject)) {
    dotEnv += `${key}=${value}\n`;
  }

  await writeFile(path.join(process.cwd(), '.env'), dotEnv);
  logger.success('Config saved to .env file');
};
