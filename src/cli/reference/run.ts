import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { type ProcessorRequests, RequestCensus } from '../census';
import { GitLabApiClient, type Occupancy } from '../client';
import { GitLabETL } from '../etl';
import { Logger } from '../logger';
import { PUBLISHED_FILES, type PublishedFile } from '../published_data';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, WORLD } from '../testing/gitlab_double';

const REFERENCE_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * The output of the reference run as it was when captured, one file per published file. Committed,
 * so a change to the gather that alters what gets published arrives as a diff to review rather than
 * as a difference between two runs nobody put side by side.
 */
export const EXPECTED_DIR = join(REFERENCE_DIR, 'expected');

/**
 * What that same run cost to make, in requests. Committed beside the output for the same reason:
 * the optimisations this is the fixed point for are worth only as much as the next change leaves
 * of them, and a saving nothing holds is one the next feature spends without anybody noticing.
 */
export const CENSUS_FILE = join(REFERENCE_DIR, 'census.json');

export interface ReferenceRun {
  /** What the run wrote, keyed by file and byte for byte, in name order rather than the disk's. */
  readonly published: ReadonlyMap<PublishedFile, string>;
  /** What each processor asked the API for, the heaviest first. */
  readonly requests: readonly ProcessorRequests[];
  readonly totalRequests: number;
  readonly occupancy: Occupancy;
}

/**
 * The gather, end to end, against the synthetic GitLab the double answers for — no token, no
 * network, no rate limit. It is the fixed point every later change to the gather is measured from:
 * what it publishes is compared against the committed capture, and what it costs is counted.
 *
 * The double refuses everything the subject is not a member of, which is the world that fills both
 * buckets: a run where everything is readable publishes no redaction, and so proves nothing about
 * the half of the gather that decides what to withhold.
 *
 * `etl.test.ts` drives the same gather against the same double for a different question — whether
 * it survives each shape of refusal — and keeps its own harness because it varies the world this
 * one holds fixed, and reads the output directory after the run rather than the bytes.
 */
export const referenceRun = async (): Promise<ReferenceRun> => {
  const outputPath = await mkdtemp(join(tmpdir(), 'rebased-reference-'));
  const census = new RequestCensus();
  const logger = new Logger();
  const config = {
    // Never sent. The transport below answers without one, which is the point of the exercise.
    token: 'no token',
    instanceUrl: WORLD.instanceUrl,
    username: WORLD.username,
    year: WORLD.year,
    outputPath,
  };
  const client = new GitLabApiClient(
    config.token,
    config.instanceUrl,
    logger,
    census.counting(gitlabDouble(NOTHING_FOREIGN_IS_READABLE)),
  );

  try {
    await new GitLabETL(client, logger, config).run();

    // Read back off the disk rather than kept from the processors, so a file the run failed to
    // write is one file short here rather than one nobody looked for.
    const written = (await readdir(outputPath)).sort();
    const published = new Map(
      await Promise.all(
        written.map(
          async (name) =>
            [name.replace(/\.json$/, '') as PublishedFile, await readFile(join(outputPath, name), 'utf8')] as const,
        ),
      ),
    );

    return { published, requests: census.byProcessor(), totalRequests: census.total, occupancy: client.occupancy };
  } finally {
    await rm(outputPath, { recursive: true, force: true });
  }
};

/** A file that is not there, as against one that could not be read: only the first has that fix. */
const isMissing = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * A committed capture, read back for comparison against a fresh run. One that was never written
 * says what to run rather than reporting a path that does not exist. Anything else the filesystem
 * refuses is passed on as it came, because a permission or a device error answered with `run the
 * capture` sends somebody after the wrong fix.
 */
const readCaptured = (path: string, what: string): Promise<string> =>
  readFile(path, 'utf8').catch((error: unknown) => {
    if (!isMissing(error)) {
      throw error;
    }
    throw new Error(`${basename(path)} has no committed reference ${what} — run \`pnpm reference:capture\`.`, {
      cause: error,
    });
  });

/** What the run published when it was captured, byte for byte, one entry per published file. */
export const capturedPublished = async (from: string = EXPECTED_DIR): Promise<Map<PublishedFile, string>> =>
  new Map(
    await Promise.all(
      PUBLISHED_FILES.map(async (file) => [file, await readCaptured(join(from, `${file}.json`), 'output')] as const),
    ),
  );

/**
 * What a run cost, in the form the capture commits: a count per processor, and the total they come
 * to. Keyed and read back by processor name rather than held in the order the report prints them,
 * so a change that makes one processor cheaper moves one line of the diff rather than reshuffling
 * the ranking under it.
 */
export interface RequestCounts {
  readonly total: number;
  readonly byProcessor: Readonly<Record<string, number>>;
}

const censusShape = z.object({
  total: z.int().nonnegative(),
  byProcessor: z.record(z.string(), z.int().nonnegative()),
});

/**
 * What that same run cost, parsed rather than trusted. A conflict on this file resolves to whatever
 * the person resolving it typed, and a census that came back a key short would otherwise surface a
 * step later as a comparison against `undefined` — which reads as a run that changed rather than as
 * a file to put right.
 */
export const capturedRequests = async (from: string = CENSUS_FILE): Promise<RequestCounts> => {
  const contents = await readCaptured(from, 'census');

  try {
    return censusShape.parse(JSON.parse(contents));
  } catch (error) {
    // Both ways the file goes wrong, under one sentence: neither the syntax error nor the schema
    // error names the file it came from, and the file is the whole of what the reader has to fix.
    throw new Error(`${basename(from)} is not a reference census: JSON with a total and a count per processor.`, {
      cause: error,
    });
  }
};

/** A run's cost, shaped for the record: the same counts, by name and in name order. */
export const requestsOf = (run: ReferenceRun): RequestCounts => ({
  total: run.totalRequests,
  byProcessor: Object.fromEntries(
    [...run.requests]
      .sort((one, other) => (one.processor < other.processor ? -1 : 1))
      .map(({ processor, requests }) => [processor, requests]),
  ),
});

const apiRequests = (count: number): string => `${count} API request${count === 1 ? '' : 's'}`;

/**
 * One sentence, or none where the two agree. A count that did not move says nothing, so a caller
 * gathering these never has to decide which of them are news.
 */
const describeChange = (subject: string, recorded: number, observed: number): string[] => {
  if (observed === recorded) {
    return [];
  }

  const difference = observed > recorded ? `${observed - recorded} more` : `${recorded - observed} fewer`;
  return [`${subject} makes ${apiRequests(observed)}, ${difference} than the ${recorded} recorded.`];
};

/**
 * Pins a run as the one every later change is measured against: what it published, and what it
 * cost to publish it, in one act.
 *
 * The output directory is emptied rather than written over, and only once the run has produced
 * something to replace it with. A published file that was renamed or dropped otherwise leaves a
 * capture nothing compares against, for a suite to report and a person to delete by hand — and a
 * directory that is not exactly what the run wrote is not a capture of it. Nothing is lost that
 * git does not hold.
 */
export const capture = async (
  run: ReferenceRun,
  expected: string = EXPECTED_DIR,
  census: string = CENSUS_FILE,
): Promise<void> => {
  await rm(expected, { recursive: true, force: true });
  await mkdir(expected, { recursive: true });
  await Promise.all([
    ...[...run.published].map(([file, content]) => writeFile(join(expected, `${file}.json`), content)),
    // Formatted as prettier would: unlike the published files, this one is not in `.prettierignore`,
    // so a capture that wrote it any other way would leave `pnpm lint` red.
    writeFile(census, `${JSON.stringify(requestsOf(run), null, 2)}\n`),
  ]);
};

/**
 * Every way a fresh run's cost differs from the recorded one, and empty where it does not differ.
 * A fall is reported as well as a rise, so that the record never stands above what the gather now
 * costs.
 *
 * Walked over both sides, so a processor that arrived and one that stopped asking for anything are
 * each counted from or to nothing rather than passing unmentioned.
 */
export const requestChanges = (recorded: RequestCounts, observed: RequestCounts): string[] => {
  const processors = [...new Set([...Object.keys(recorded.byProcessor), ...Object.keys(observed.byProcessor)])].sort();

  return [
    ...processors.flatMap((processor) =>
      describeChange(
        `The ${processor} processor`,
        recorded.byProcessor[processor] ?? 0,
        observed.byProcessor[processor] ?? 0,
      ),
    ),
    ...describeChange('The reference run', recorded.total, observed.total),
  ];
};

/**
 * What the run cost, as a capture leaves behind for whoever reads the diff. The mean occupancy is
 * what tells a run held up by the number of requests it makes from one held up by work it did a
 * step at a time: near the limit is the first, near one is the second.
 *
 * The span is from the first slot taken to the last one given back, idle stretches included, so the
 * mean is the run's parallelism rather than its parallelism while busy. Near zero is a third
 * reading, and the one the double gives: the gather spends nearly all of that span waiting on
 * nothing, because an answer from memory costs microseconds. Latencies are what make it a reading
 * about a real gather.
 */
export const describeRun = (run: ReferenceRun): string[] => {
  const column = String(run.totalRequests).length;

  return [
    `${run.totalRequests} API requests over ${Math.round(run.occupancy.elapsedMs)}ms, at a mean of ${run.occupancy.mean.toFixed(2)} of ${GitLabApiClient.CONCURRENCY} concurrent`,
    ...run.requests.map(({ processor, requests }) => `  ${String(requests).padStart(column)}  ${processor}`),
  ];
};
