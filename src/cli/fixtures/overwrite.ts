import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DOT_ENV, type RecordedRun, readFromDotEnv } from '../dot_env';
import { PUBLISHED_DATA_DIR } from '../published_data';

const MARK = 'tmp/fixtures.json';

const absentAsEmpty =
  <Value>(empty: Value) =>
  (error: NodeJS.ErrnoException): Value => {
    if (error.code === 'ENOENT') return empty;
    throw error;
  };

const digest = (contents: Buffer | string): string => createHash('sha256').update(contents).digest('hex');

const fingerprint = async (root: string): Promise<Record<string, string>> => {
  const directory = path.join(root, PUBLISHED_DATA_DIR);
  const names = (await readdir(directory).catch(absentAsEmpty<string[]>([]))).sort();
  const files = await Promise.all(
    names.map(async (name) => [`${PUBLISHED_DATA_DIR}/${name}`, digest(await readFile(path.join(directory, name)))]),
  );

  const recorded = await readFromDotEnv(path.join(root, DOT_ENV)).catch(absentAsEmpty<RecordedRun>({}));
  const values = Object.entries(recorded).filter(([, value]) => value !== undefined);

  return Object.fromEntries([...files, ...values.map(([key, value]) => [`${DOT_ENV} ${key}`, value])]);
};

/** Records what fixtures:generate just wrote, so a later run can tell it from a report another writer left. */
export const markFixtures = async (root: string): Promise<void> => {
  await writeFile(path.join(root, MARK), JSON.stringify(await fingerprint(root), null, 2));
};

export const whyNotOverwrite = async (root: string): Promise<string | undefined> => {
  const held = await fingerprint(root);
  const marked = JSON.parse(await readFile(path.join(root, MARK), 'utf8').catch(absentAsEmpty('{}'))) as Record<
    string,
    string
  >;
  const unmarked = Object.keys(held).filter((name) => marked[name] !== held[name]);
  if (unmarked.length === 0) return undefined;

  const where = [PUBLISHED_DATA_DIR, DOT_ENV].filter((place) => unmarked.some((name) => name.startsWith(place)));
  return `Not overwriting ${where.join(' and ')}: they hold a report fixtures:generate did not write. Move it aside, or pass --force to overwrite it.`;
};
