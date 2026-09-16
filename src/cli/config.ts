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
  /** Lifts the ownership check and empties every private bucket, so the two agree whoever the token is. */
  publicOnly: boolean;
}

// Commander builds the flag from this and the ownership failure tells the user to pass it, so the
// two cannot come to disagree about its spelling.
export const PUBLIC_ONLY_OPTION = 'publicOnly' satisfies keyof ETLConfig;

/** `Date.UTC` maps 0-99 onto 1900-1999, so `25` and `0025` would silently report on 1925 rather than fail. */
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

/** Astro inlines these into the pages; what `saveToDotEnv` writes beyond them, it computes. */
type SiteEnvironment = Pick<ETLConfig, 'instanceUrl' | 'username' | 'year'>;

export const saveToDotEnv = async (config: SiteEnvironment, logger: Logger) => {
  logger.info('Saving config to .env file');
  let dotEnv = '';
  const envObject = {
    PUBLIC_GITLAB_INSTANCE_URL: config.instanceUrl,
    PUBLIC_GITLAB_USERNAME: config.username,
    PUBLIC_GITLAB_YEAR: config.year,
    PUBLIC_LAST_RUN_DATE: new Date().toISOString(),
  };
  for (const [key, value] of Object.entries(envObject)) {
    dotEnv += `${key}=${value}\n`;
  }

  await writeFile(path.join(process.cwd(), '.env'), dotEnv);
  logger.success('Config saved to .env file');
};
