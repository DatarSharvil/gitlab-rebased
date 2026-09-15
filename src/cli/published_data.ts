import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import { runCapabilitiesSchema } from '~/shared/capabilities';
import { epicsSchema } from './epics/epics_etl';
import { issuesSchema } from './issues/issue_etl';
import { mergeRequestsSchema } from './merge_request/merge_request_etl';
import { gitLabNetworkSchema } from './network_graph/network_graph_etl';
import { userDetailsOutputSchema } from './user_info/user_details_etl';
import { userInfoSchema } from './user_info/user_etl';

/** The CLI parses on the way out and the build on the way in, so the two ends cannot drift into separate lists. */
export const PUBLISHED_SCHEMAS = {
  run_capabilities: runCapabilitiesSchema,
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

export type PublishedData = {
  [File in PublishedFile]: z.infer<(typeof PUBLISHED_SCHEMAS)[File]>;
};

export interface PublishedDataFailure {
  file: string;
  problems: string[];
}

/** Every file or none: a partial set is data the gate is about to fail the build over. */
export type PublishedDataParse =
  { success: true; data: PublishedData } | { success: false; failures: PublishedDataFailure[] };

interface PublishedFileValue {
  file: PublishedFile;
  value: unknown;
}

const REPORTED_PROBLEMS = 5;

/** The type, never the value: the value is the data we decided not to publish. */
const jsonType = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  return Array.isArray(value) ? 'array' : typeof value;
};

// An array index is a count of records, not a field name, so one bad field reports one path.
const fieldPath = (segments: PropertyKey[]): string =>
  segments.map((segment) => (typeof segment === 'number' ? '[]' : String(segment))).join('.');

/** Field paths only, never zod's wording and never a value: this message reaches a public CI job log. */
const problemPaths = (error: z.ZodError, data: unknown): string[] => {
  const paths = error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => fieldPath([...issue.path, key]));
    }
    // An empty path is the whole file failing to be an object, which holds only while no schema checks a root.
    return [fieldPath(issue.path) || `not an object, but ${jsonType(data)}`];
  });
  return [...new Set(paths)];
};

const checkFile = async (
  outputPath: string,
  file: PublishedFile,
): Promise<PublishedFileValue | PublishedDataFailure> => {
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
    return { file, value: result.data };
  }

  const paths = problemPaths(result.error, data);
  const problems = paths.slice(0, REPORTED_PROBLEMS);
  if (paths.length > REPORTED_PROBLEMS) {
    problems.push(`...and ${paths.length - REPORTED_PROBLEMS} more`);
  }
  return { file, problems };
};

/** The build validates what it reads: an older CLI's output or an edited file would reach published HTML. */
export const checkPublishedData = async (outputPath: string): Promise<PublishedDataParse> => {
  const checked = await Promise.all(PUBLISHED_FILES.map((file) => checkFile(outputPath, file)));

  const failures: PublishedDataFailure[] = [];
  const parsed: [PublishedFile, unknown][] = [];
  for (const result of checked) {
    if ('problems' in result) failures.push(result);
    else parsed.push([result.file, result.value]);
  }

  if (failures.length > 0) {
    return { success: false, failures };
  }
  // `Object.fromEntries` loses the file-to-schema pairing `PublishedData` states; the cast puts it back.
  return { success: true, data: Object.fromEntries(parsed) as PublishedData };
};

export const describePublishedDataFailures = (failures: PublishedDataFailure[]): string =>
  [
    `${failures.length} file(s) in ${PUBLISHED_DATA_DIR}/ do not match the schemas the site is built from:`,
    ...failures.map(({ file, problems }) => `  ${file}.json: ${problems.join(', ')}`),
    `Re-run the CLI on this revision to regenerate ${PUBLISHED_DATA_DIR}/.`,
  ].join('\n');

/** Its own directory under `tmp/`: a rule about what may be published must tell these files from other tools'. */
export const PUBLISHED_DATA_DIR = 'tmp/published';

/** Throws rather than hand back a half-checked set: a page's frontmatter runs inside the build the gate stops. */
export const readPublishedData = async (outputPath: string = PUBLISHED_DATA_DIR): Promise<PublishedData> => {
  const parse = await checkPublishedData(outputPath);
  if (!parse.success) {
    throw new Error(describePublishedDataFailures(parse.failures));
  }
  return parse.data;
};

export const publishedDataGate = (outputPath: string = PUBLISHED_DATA_DIR) => ({
  name: 'published-data',
  hooks: {
    // Ahead of the first page, so bad data is one message naming every file, not whichever rendered first.
    'astro:build:start': async (): Promise<void> => {
      await readPublishedData(outputPath);
    },
  },
});
