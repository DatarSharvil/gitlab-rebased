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

/** One file's contents as JSON, or why the set does not have them. Never the contents in the reason. */
export type PublishedFileRead = { readonly value: unknown } | { readonly problem: string };

/**
 * Where a set of published files comes from: a directory the CLI wrote, or a report held whole.
 * The gate below is one gate whichever it is, because a second reader is a second answer to what
 * may be published and the wrong one is the one nobody is looking at.
 */
export interface PublishedSource {
  /** Where the set came from, named in a failure: a store holds many, and the file alone says which. */
  readonly at: string;
  /** What to do about a failure, which is not the same thing for a directory and for a stored row. */
  readonly remedy: string;
  read(file: PublishedFile): Promise<PublishedFileRead>;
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
  source: PublishedSource,
  file: PublishedFile,
): Promise<PublishedFileValue | PublishedDataFailure> => {
  const read = await source.read(file);
  if ('problem' in read) {
    return { file, problems: [read.problem] };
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

/** The build validates what it reads: an older CLI's output or an edited file would reach published HTML. */
export const checkPublishedData = async (source: PublishedSource): Promise<PublishedDataParse> => {
  const checked = await Promise.all(PUBLISHED_FILES.map((file) => checkFile(source, file)));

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

export const describePublishedDataFailures = (failures: PublishedDataFailure[], source: PublishedSource): string =>
  [
    `${failures.length} file(s) of the report in ${source.at} do not match the schemas the site is built from:`,
    ...failures.map(({ file, problems }) => `  ${file}.json: ${problems.join(', ')}`),
    source.remedy,
  ].join('\n');

/** Its own directory under `tmp/`: a rule about what may be published must tell these files from other tools'. */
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

/** A report already in hand rather than on a disk: one value with a member per file, however it was stored. */
export const fromReport = (report: unknown, at: string): PublishedSource => {
  // Anything that is not a set of members is a report holding none of them, so the failure names
  // every file rather than being thrown from somewhere that names none.
  const held: Record<string, unknown> =
    typeof report === 'object' && report !== null && !Array.isArray(report) ? (report as Record<string, unknown>) : {};

  return {
    at,
    // Re-running the CLI leaves the stored one exactly as it is, which is the half people forget.
    remedy: 'Re-run the CLI on this revision and load what it writes into the store again.',
    read: (file) => Promise.resolve(file in held ? { value: held[file] } : { problem: 'is not in the report' }),
  };
};

/** Throws rather than hand back a half-checked set: a page's frontmatter runs inside the build the gate stops. */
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
    // Ahead of the first page, so bad data is one message naming every file, not whichever rendered first.
    'astro:build:start': async (): Promise<void> => {
      await readPublishedData(fromDirectory(outputPath));
    },
  },
});
