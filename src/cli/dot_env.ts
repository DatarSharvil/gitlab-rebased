import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ETLConfig } from './config';
import type { Logger } from './logger';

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
