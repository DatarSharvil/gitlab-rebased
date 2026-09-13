import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ProcessorRequests, RequestCensus } from '../census';
import { GitLabApiClient, type Occupancy } from '../client';
import { GitLabETL } from '../etl';
import { Logger } from '../logger';
import { PUBLISHED_FILES, type PublishedFile } from '../published_data';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, WORLD } from '../testing/gitlab_double';

/**
 * The output of the reference run as it was when captured, one file per published file. Committed,
 * so a change to the gather that alters what gets published arrives as a diff to review rather than
 * as a difference between two runs nobody put side by side.
 */
export const EXPECTED_DIR = join(dirname(fileURLToPath(import.meta.url)), 'expected');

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
 * The committed capture, read back for comparison against a fresh run. A published file with no
 * capture — the state a tenth processor arrives in — says what to run rather than reporting a path
 * that does not exist. Anything else the filesystem refuses is passed on as it came, because a
 * permission or a device error answered with `run the capture` sends somebody after the wrong fix.
 */
export const capturedPublished = async (from: string = EXPECTED_DIR): Promise<Map<PublishedFile, string>> =>
  new Map(
    await Promise.all(
      PUBLISHED_FILES.map(
        async (file) =>
          [
            file,
            await readFile(join(from, `${file}.json`), 'utf8').catch((error: unknown) => {
              if (!isMissing(error)) {
                throw error;
              }
              throw new Error(`${file}.json has no committed reference output — run \`pnpm reference:capture\`.`, {
                cause: error,
              });
            }),
          ] as const,
      ),
    ),
  );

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
