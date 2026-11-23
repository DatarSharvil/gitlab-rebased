import type { z } from 'zod';
import { RECORD_SETS } from './run/gathered';

const { groups: _groups, probed_capabilities: _probed, ...published } = RECORD_SETS;

export const PUBLISHED_SCHEMAS = published;

export type PublishedFile = keyof typeof PUBLISHED_SCHEMAS;

export const PUBLISHED_FILES = Object.keys(PUBLISHED_SCHEMAS) as PublishedFile[];

type Optional = 'contributions' | 'awards';

export const OPTIONAL_FILES: readonly PublishedFile[] = ['contributions', 'awards'];

type Contents<File extends PublishedFile> = z.infer<(typeof PUBLISHED_SCHEMAS)[File]>;

export type PublishedData = { [File in Exclude<PublishedFile, Optional>]: Contents<File> } & {
  [File in Optional]?: Contents<File>;
};

export const reportFrom = (sets: Iterable<readonly [string, unknown]>): PublishedData | undefined => {
  const held = new Map(sets);

  if (PUBLISHED_FILES.some((file) => !held.has(file))) return undefined;
  return Object.fromEntries(PUBLISHED_FILES.map((file) => [file, held.get(file)])) as PublishedData;
};

export const setsMissingFrom = (sets: Iterable<readonly [string, unknown]>): PublishedFile[] => {
  const held = new Map(sets);

  return PUBLISHED_FILES.filter((file) => !held.has(file));
};
