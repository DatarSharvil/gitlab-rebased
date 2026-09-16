import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { asyncLocalScope } from '../async_scope';
import { gather, type RunCost } from '../gather';
import { ConsoleLogger } from '../logger';
import { PUBLISHED_FILES, type PublishedFile } from '../published_data';
import { toDirectory } from '../sink';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '../testing/gitlab_double';
import { CALIBRATED_WORLD } from '../testing/world';

const REFERENCE_DIR = dirname(fileURLToPath(import.meta.url));

// Committed, so a change to what the gather publishes arrives as a diff to review.
export const EXPECTED_DIR = join(REFERENCE_DIR, 'expected');

// Committed too: a saving nothing holds is one the next feature spends without anybody noticing.
export const CENSUS_FILE = join(REFERENCE_DIR, 'census.json');

export interface ReferenceRun extends RunCost {
  /** Byte for byte, in name order rather than the disk's. */
  readonly published: ReadonlyMap<PublishedFile, string>;
}

// Gap: every shape of refusal is only ever met at two projects, so a failure needing both is met by no suite.
export const referenceRun = async (): Promise<ReferenceRun> => {
  const outputPath = await mkdtemp(join(tmpdir(), 'rebased-reference-'));
  const logger = new ConsoleLogger();
  const config = {
    instanceUrl: CALIBRATED_WORLD.instanceUrl,
    username: CALIBRATED_WORLD.username,
    year: CALIBRATED_WORLD.year,
    // The golden master is the fuller run: a public-only one writes a strict subset of it.
    publicOnly: false,
  };

  try {
    // Calibrated volumes: over a world of two projects, a census reports a fifth of a real run as two requests.
    // Refusing everything foreign fills both buckets: a world where all is readable publishes no redaction.
    const cost = await gather({
      transport: gitlabDouble(NOTHING_FOREIGN_IS_READABLE, CALIBRATED_WORLD),
      config,
      sink: toDirectory(outputPath),
      logger,
      // The census is what this run is captured for, so it reads the scope the command line runs under.
      scope: asyncLocalScope(),
    });

    // Read back off the disk rather than taken from the sink, so a file the run failed to write is
    // one file short here rather than one nobody looked for, and so the golden master is of bytes.
    const written = (await readdir(outputPath)).sort();
    const published = new Map(
      await Promise.all(
        written.map(
          async (name) =>
            [name.replace(/\.json$/, '') as PublishedFile, await readFile(join(outputPath, name), 'utf8')] as const,
        ),
      ),
    );

    return { ...cost, published };
  } finally {
    await rm(outputPath, { recursive: true, force: true });
  }
};

const isMissing = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

const readCaptured = (path: string, what: string): Promise<string> =>
  readFile(path, 'utf8').catch((error: unknown) => {
    // Only a missing file gets that message: a permission error answered with it sends somebody after the wrong fix.
    if (!isMissing(error)) {
      throw error;
    }
    throw new Error(`${basename(path)} has no committed reference ${what} — run \`pnpm reference:capture\`.`, {
      cause: error,
    });
  });

export const capturedPublished = async (from: string = EXPECTED_DIR): Promise<Map<PublishedFile, string>> =>
  new Map(
    await Promise.all(
      PUBLISHED_FILES.map(async (file) => [file, await readCaptured(join(from, `${file}.json`), 'output')] as const),
    ),
  );

// Keyed by processor rather than held in print order, so a cheaper processor moves one line of the diff.
export interface RequestCounts {
  readonly total: number;
  readonly byProcessor: Readonly<Record<string, number>>;
}

const censusShape = z.object({
  total: z.int().nonnegative(),
  byProcessor: z.record(z.string(), z.int().nonnegative()),
});

// Parsed, not trusted: a conflict resolved by hand would otherwise surface as a comparison against `undefined`.
export const capturedRequests = async (from: string = CENSUS_FILE): Promise<RequestCounts> => {
  const contents = await readCaptured(from, 'census');

  try {
    return censusShape.parse(JSON.parse(contents));
  } catch (error) {
    // Neither the syntax error nor the schema error names the file it came from, which is what the reader fixes.
    throw new Error(`${basename(from)} is not a reference census: JSON with a total and a count per processor.`, {
      cause: error,
    });
  }
};

export const requestsOf = (run: ReferenceRun): RequestCounts => ({
  total: run.totalRequests,
  byProcessor: Object.fromEntries(
    [...run.requests]
      .sort((one, other) => (one.processor < other.processor ? -1 : 1))
      .map(({ processor, requests }) => [processor, requests]),
  ),
});

// Said once here, so the report and the interface map agree on the plural.
export const apiRequests = (count: number): string => `${count} API request${count === 1 ? '' : 's'}`;

// Empty where the two agree, so a caller gathering these never has to decide which are news.
const describeChange = (subject: string, recorded: number, observed: number): string[] => {
  if (observed === recorded) {
    return [];
  }

  const difference = observed > recorded ? `${observed - recorded} more` : `${recorded - observed} fewer`;
  return [`${subject} makes ${apiRequests(observed)}, ${difference} than the ${recorded} recorded.`];
};

export const capture = async (
  run: ReferenceRun,
  expected: string = EXPECTED_DIR,
  census: string = CENSUS_FILE,
): Promise<void> => {
  // Emptied rather than written over: a renamed or dropped file would otherwise leave a stale capture behind.
  await rm(expected, { recursive: true, force: true });
  await mkdir(expected, { recursive: true });
  await Promise.all([
    ...[...run.published].map(([file, content]) => writeFile(join(expected, `${file}.json`), content)),
    // Formatted as prettier would: this file is not in `.prettierignore`, so any other way leaves `pnpm lint` red.
    writeFile(census, `${JSON.stringify(requestsOf(run), null, 2)}\n`),
  ]);
};

// A fall is reported as well as a rise, so the record never stands above what the gather now costs.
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
