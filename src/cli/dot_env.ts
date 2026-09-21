import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ETLConfig } from './config';
import type { Logger } from './run/logger';

/** What the run says about itself. The `PUBLIC_` four are the ones Astro inlines into the pages. */
type SiteEnvironment = Pick<ETLConfig, 'instanceUrl' | 'username' | 'year' | 'publicOnly'>;

/** Beside the report rather than among its files: this is where a run says what it was. */
export const DOT_ENV = '.env';

/** Which key a line assigns, for deciding whether this run is the one that owns it. */
const ASSIGNS = /^\s*([A-Z][A-Z\d_]*)\s*=/;

/** The same file holds how this checkout reaches its store and signs in, which no run is asked
 * about. What a run owns is rewritten; every other line, blank and comment alike, is left where it
 * was found, with the gap this run's own keys left behind closed up. */
const besides = (held: string, owned: Set<string>): string[] => {
  const kept = held.split('\n').filter((line) => {
    const key = ASSIGNS.exec(line)?.[1];

    return key === undefined || !owned.has(key);
  });

  while (kept.at(-1)?.trim() === '') kept.pop();
  return kept;
};

export const saveToDotEnv = async (config: SiteEnvironment, logger: Logger) => {
  logger.info('Saving config to .env file');
  const envObject = {
    PUBLIC_GITLAB_INSTANCE_URL: config.instanceUrl,
    PUBLIC_GITLAB_USERNAME: config.username,
    PUBLIC_GITLAB_YEAR: config.year,
    PUBLIC_LAST_RUN_DATE: new Date().toISOString(),
    GITLAB_TOKEN_OWNER: config.publicOnly ? 'other' : 'subject',
  };
  const file = path.join(process.cwd(), DOT_ENV);
  const held = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const kept = besides(held, new Set(Object.keys(envObject)));
  const recorded = Object.entries(envObject).map(([key, value]) => `${key}=${value}`);

  await writeFile(file, `${[...kept, ...recorded].join('\n')}\n`);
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

export const readFromDotEnv = async (file: string = DOT_ENV): Promise<RecordedRun> => {
  const text = await readFile(file, 'utf8');
  const assigned = new Map([...text.matchAll(ASSIGNMENT)].map(([, key, value]) => [key, value.trim()]));

  return Object.fromEntries(Object.entries(RECORDED).map(([name, key]) => [name, assigned.get(key)]));
};
