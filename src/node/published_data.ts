import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import { instanceCapabilitiesSchema } from '../shared/capabilities';
import { epicsSchema } from './epics/epics_etl';
import { issuesSchema } from './issues/issue_etl';
import { mergeRequestsSchema } from './merge_request/merge_request_etl';
import { gitLabNetworkSchema } from './network_graph/network_graph_etl';
import { userDetailsOutputSchema } from './user_info/user_details_etl';
import { userInfoSchema } from './user_info/user_etl';

/**
 * The files the site imports from the output directory, and the schema each must satisfy.
 * The CLI parses against these on the way out and the build parses against these on the way
 * in, so the two ends of the pipe cannot drift apart into separate lists.
 */
export const PUBLISHED_SCHEMAS = {
  instance_capabilities: instanceCapabilitiesSchema,
  user_info: userInfoSchema,
  epics: epicsSchema,
  issues: issuesSchema,
  assigned_merge_requests: mergeRequestsSchema,
  reviewed_merge_requests: mergeRequestsSchema,
  authored_merge_requests: mergeRequestsSchema,
  network_graph: gitLabNetworkSchema,
  user_details: userDetailsOutputSchema,
} satisfies Record<string, z.ZodType>;

export type PublishedFile = keyof typeof PUBLISHED_SCHEMAS;

export const PUBLISHED_FILES = Object.keys(PUBLISHED_SCHEMAS) as PublishedFile[];

export interface PublishedDataFailure {
  file: string;
  problems: string[];
}

const REPORTED_PROBLEMS = 5;

/**
 * The type, never the value. An issue with no path is the whole file failing to be an object,
 * where there is no field to name and the type is the entire diagnosis.
 */
const jsonType = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  return Array.isArray(value) ? 'array' : typeof value;
};

// An array index is a count of records, not a field name, so a file whose every record carries
// the same bad field reports one path rather than one per record.
const fieldPath = (segments: PropertyKey[]): string =>
  segments.map((segment) => (typeof segment === 'number' ? '[]' : String(segment))).join('.');

/**
 * Field paths only, never the wording zod chose and never a value from the file. This message
 * reaches a public CI job log, and the data that fails this parse is the data we decided not
 * to publish.
 */
const problemPaths = (error: z.ZodError, data: unknown): string[] => {
  const paths = error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => fieldPath([...issue.path, key]));
    }
    // An empty path is the whole file failing to be an object. That reading holds only while no
    // schema here carries a root-level check of its own, which a test pins.
    return [fieldPath(issue.path) || `not an object, but ${jsonType(data)}`];
  });
  return [...new Set(paths)];
};

const checkFile = async (outputPath: string, file: PublishedFile): Promise<PublishedDataFailure | undefined> => {
  let raw: string;
  try {
    raw = await readFile(path.join(outputPath, `${file}.json`), 'utf8');
  } catch {
    return { file, problems: ['could not be read'] };
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { file, problems: ['is not valid JSON'] };
  }

  const result = PUBLISHED_SCHEMAS[file].safeParse(data);
  if (result.success) {
    return undefined;
  }

  const paths = problemPaths(result.error, data);
  const problems = paths.slice(0, REPORTED_PROBLEMS);
  if (paths.length > REPORTED_PROBLEMS) {
    problems.push(`...and ${paths.length - REPORTED_PROBLEMS} more`);
  }
  return { file, problems };
};

/**
 * Parses every file the site is about to inline into a page. The CLI validates what it writes,
 * but nothing has ever validated what the build reads, so output from an older CLI, a partial
 * run or an edited file reached published HTML unchecked.
 */
export const checkPublishedData = async (outputPath: string): Promise<PublishedDataFailure[]> => {
  const checked = await Promise.all(PUBLISHED_FILES.map((file) => checkFile(outputPath, file)));
  return checked.filter((failure): failure is PublishedDataFailure => failure !== undefined);
};

export const describePublishedDataFailures = (failures: PublishedDataFailure[]): string =>
  [
    `${failures.length} file(s) in ${PUBLISHED_DATA_DIR}/ do not match the schemas the site is built from:`,
    ...failures.map(({ file, problems }) => `  ${file}.json: ${problems.join(', ')}`),
    `Re-run the CLI on this revision to regenerate ${PUBLISHED_DATA_DIR}/.`,
  ].join('\n');

/** Every page imports from this directory by literal path, so the site can read no other. */
export const PUBLISHED_DATA_DIR = 'tmp';

export const publishedDataGate = (outputPath: string = PUBLISHED_DATA_DIR) => ({
  name: 'published-data',
  hooks: {
    'astro:build:start': async (): Promise<void> => {
      const failures = await checkPublishedData(outputPath);
      if (failures.length > 0) {
        throw new Error(describePublishedDataFailures(failures));
      }
    },
  },
});
