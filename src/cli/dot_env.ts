import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ETLConfig } from './config';
import type { Logger } from './logger';

/** What the run says about itself. The `PUBLIC_` four are the ones Astro inlines into the pages. */
type SiteEnvironment = Pick<ETLConfig, 'instanceUrl' | 'username' | 'year' | 'publicOnly'>;

/** Beside the report rather than among its files: this is where a run says what it was. */
export const DOT_ENV = '.env';

export const saveToDotEnv = async (config: SiteEnvironment, logger: Logger) => {
  logger.info('Saving config to .env file');
  let dotEnv = '';
  const envObject = {
    PUBLIC_GITLAB_INSTANCE_URL: config.instanceUrl,
    PUBLIC_GITLAB_USERNAME: config.username,
    PUBLIC_GITLAB_YEAR: config.year,
    PUBLIC_LAST_RUN_DATE: new Date().toISOString(),
    // Unprefixed, because a page renders nothing from it: it says whether the private half of the
    // year is absent because there was none or because this token could not see it.
    GITLAB_TOKEN_OWNER: config.publicOnly ? 'other' : 'subject',
  };
  for (const [key, value] of Object.entries(envObject)) {
    dotEnv += `${key}=${value}\n`;
  }

  await writeFile(path.join(process.cwd(), DOT_ENV), dotEnv);
  logger.success('Config saved to .env file');
};

/** Which key each of the five above was written under. Held to the writer by the test beside this. */
const RECORDED = {
  instanceUrl: 'PUBLIC_GITLAB_INSTANCE_URL',
  username: 'PUBLIC_GITLAB_USERNAME',
  year: 'PUBLIC_GITLAB_YEAR',
  gatheredAt: 'PUBLIC_LAST_RUN_DATE',
  tokenOwner: 'GITLAB_TOKEN_OWNER',
} as const;

export type RecordedRun = { [Name in keyof typeof RECORDED]?: string };

const ASSIGNMENT = /^\s*([A-Z][A-Z\d_]*)\s*=\s*(.*)$/gm;

/**
 * What a run recorded beside its report, read back. A key the file does not carry comes back
 * `undefined` rather than as a failure: whoever needs one has a better thing to say about its
 * absence than this does.
 */
export const readFromDotEnv = async (file: string = DOT_ENV): Promise<RecordedRun> => {
  const text = await readFile(file, 'utf8');
  const assigned = new Map([...text.matchAll(ASSIGNMENT)].map(([, key, value]) => [key, value.trim()]));

  return Object.fromEntries(Object.entries(RECORDED).map(([name, key]) => [name, assigned.get(key)]));
};
