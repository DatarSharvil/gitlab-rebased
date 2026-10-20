import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import {
  OPTIONAL_FILES,
  PUBLISHED_FILES,
  PUBLISHED_SCHEMAS,
  type PublishedData,
  type PublishedFile,
  reportFrom,
  setsMissingFrom,
} from './published_files';

export {
  OPTIONAL_FILES,
  PUBLISHED_FILES,
  PUBLISHED_SCHEMAS,
  type PublishedData,
  type PublishedFile,
  reportFrom,
  setsMissingFrom,
};

export interface PublishedDataFailure {
  file: string;
  problems: string[];
}

export type PublishedDataParse =
  | { success: true; data: PublishedData }
  | { success: false; failures: PublishedDataFailure[] };

interface PublishedFileValue {
  file: PublishedFile;
  value: unknown;
}

type PublishedFileRead = { readonly value: unknown } | { readonly problem: string };

export interface PublishedSource {
  readonly at: string;
  readonly remedy: string;
  read(file: PublishedFile): Promise<PublishedFileRead>;
}

const REPORTED_PROBLEMS = 5;

const jsonType = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  return Array.isArray(value) ? 'array' : typeof value;
};

const fieldPath = (segments: PropertyKey[]): string =>
  segments.map((segment) => (typeof segment === 'number' ? '[]' : String(segment))).join('.');

/** Field paths only, never zod's wording and never a value: this message reaches a public CI job log. */
export const problemPaths = (error: z.ZodError, data: unknown): string[] => {
  const paths = error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => fieldPath([...issue.path, key]));
    }
    return [fieldPath(issue.path) || `not an object, but ${jsonType(data)}`];
  });
  return [...new Set(paths)];
};

const checkFile = async (
  source: PublishedSource,
  file: PublishedFile,
): Promise<PublishedFileValue | PublishedDataFailure | undefined> => {
  const read = await source.read(file);
  if ('problem' in read) {
    return OPTIONAL_FILES.includes(file) ? undefined : { file, problems: [read.problem] };
  }

  const result = PUBLISHED_SCHEMAS[file].safeParse(read.value);
  if (result.success) {
    return { file, value: result.data };
  }

  const paths = problemPaths(result.error, read.value);
  const problems = paths.slice(0, REPORTED_PROBLEMS);
  if (paths.length > REPORTED_PROBLEMS) {
    problems.push(`...and ${paths.length - REPORTED_PROBLEMS} more`);
  }
  return { file, problems };
};

export const checkPublishedData = async (source: PublishedSource): Promise<PublishedDataParse> => {
  const checked = await Promise.all(PUBLISHED_FILES.map((file) => checkFile(source, file)));

  const failures: PublishedDataFailure[] = [];
  const parsed: [PublishedFile, unknown][] = [];
  for (const result of checked) {
    if (result === undefined) continue;
    if ('problems' in result) failures.push(result);
    else parsed.push([result.file, result.value]);
  }

  if (failures.length > 0) {
    return { success: false, failures };
  }
  // `Object.fromEntries` loses the file-to-schema pairing `PublishedData` states; the cast puts it back.
  return { success: true, data: Object.fromEntries(parsed) as PublishedData };
};

export const describePublishedDataFailures = (failures: PublishedDataFailure[], source: PublishedSource): string =>
  [
    `${failures.length} file(s) of the report in ${source.at} do not match the schemas the site is built from:`,
    ...failures.map(({ file, problems }) => `  ${file}.json: ${problems.join(', ')}`),
    source.remedy,
  ].join('\n');

export const PUBLISHED_DATA_DIR = 'tmp/published';

export const fromDirectory = (outputPath: string = PUBLISHED_DATA_DIR): PublishedSource => ({
  at: outputPath,
  remedy: `Re-run the CLI on this revision to regenerate ${outputPath}/.`,
  read: async (file) => {
    let raw: string;
    try {
      raw = await readFile(path.join(outputPath, `${file}.json`), 'utf8');
    } catch {
      return { problem: 'could not be read' };
    }

    try {
      return { value: JSON.parse(raw) };
    } catch {
      return { problem: 'is not valid JSON' };
    }
  },
});

const RELOAD_IT = 'Re-run the CLI on this revision and load what it writes into the store again.';

export const fromReport = (report: unknown, at: string, remedy: string = RELOAD_IT): PublishedSource => {
  const held: Record<string, unknown> =
    typeof report === 'object' && report !== null && !Array.isArray(report) ? (report as Record<string, unknown>) : {};

  return {
    at,
    remedy,
    read: (file) => Promise.resolve(file in held ? { value: held[file] } : { problem: 'is not in the report' }),
  };
};

export const readPublishedData = async (source: PublishedSource = fromDirectory()): Promise<PublishedData> => {
  const parse = await checkPublishedData(source);
  if (!parse.success) {
    throw new Error(describePublishedDataFailures(parse.failures, source));
  }
  return parse.data;
};

export const publishedDataGate = (outputPath: string = PUBLISHED_DATA_DIR) => ({
  name: 'published-data',
  hooks: {
    'astro:build:start': async (): Promise<void> => {
      await readPublishedData(fromDirectory(outputPath));
    },
  },
});
