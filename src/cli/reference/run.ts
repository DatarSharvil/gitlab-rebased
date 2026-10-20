import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { asyncLocalScope } from '../async_scope';
import { gather, type RunCost } from '../gather';
import type { PublishedFile } from '../published_data';
import { ConsoleLogger, commandLineReader } from '../run/logger';
import { toDirectory } from '../run/sink';
import { type AskedFor, askedFor } from '../testing/asked_for';
import { type Slow, timingOut } from '../testing/failing';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '../testing/gitlab_double';
import { CALIBRATED_WORLD } from '../testing/world';

const REFERENCE_DIR = dirname(fileURLToPath(import.meta.url));

export const EXPECTED_DIR = join(REFERENCE_DIR, 'expected');

export const CENSUS_FILE = join(REFERENCE_DIR, 'census.json');

export interface ReferenceRun extends RunCost {
  readonly published: ReadonlyMap<PublishedFile, string>;
  readonly asked: Omit<AskedFor, 'transport'>;
}

export const referenceRun = async (slow: Slow = () => false): Promise<ReferenceRun> => {
  const outputPath = await mkdtemp(join(tmpdir(), 'rebased-reference-'));
  const logger = new ConsoleLogger(commandLineReader());
  const config = {
    instanceUrl: CALIBRATED_WORLD.instanceUrl,
    username: CALIBRATED_WORLD.username,
    year: CALIBRATED_WORLD.year,
    publicOnly: false,
  };

  const { transport, ...asked } = askedFor(
    timingOut(gitlabDouble(NOTHING_FOREIGN_IS_READABLE, CALIBRATED_WORLD), slow),
  );

  try {
    const cost = await gather({
      transport,
      config,
      sink: toDirectory(outputPath),
      logger,
      scope: asyncLocalScope(),
    });

    const written = (await readdir(outputPath)).sort();
    const published = new Map(
      await Promise.all(
        written.map(
          async (name) =>
            [name.replace(/\.json$/, '') as PublishedFile, await readFile(join(outputPath, name), 'utf8')] as const,
        ),
      ),
    );

    return { ...cost, published, asked };
  } finally {
    await rm(outputPath, { recursive: true, force: true });
  }
};

const isMissing = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

const readCaptured = (path: string): Promise<string> =>
  readFile(path, 'utf8').catch((error: unknown) => {
    if (!isMissing(error)) {
      throw error;
    }
    throw new Error(`${basename(path)} has no committed reference census — run \`pnpm reference:capture\`.`, {
      cause: error,
    });
  });

export const capturedFiles = async (): Promise<ReadonlyMap<string, string>> => {
  const names = (await readdir(EXPECTED_DIR)).filter((name) => name.endsWith('.json')).sort();

  return new Map(
    await Promise.all(
      names.map(
        async (name) => [name.replace(/\.json$/, ''), await readFile(join(EXPECTED_DIR, name), 'utf8')] as const,
      ),
    ),
  );
};

export const publishedChanges = (
  captured: ReadonlyMap<string, string>,
  published: ReadonlyMap<string, string>,
): string[] =>
  [...new Set([...captured.keys(), ...published.keys()])].sort().flatMap((file) => {
    const was = captured.get(file);
    const is = published.get(file);
    if (was === is) return [];
    if (was === undefined) return [`${file}.json is published and has no capture.`];
    if (is === undefined) return [`${file}.json is captured and no longer published.`];
    return [`${file}.json differs from its capture.`];
  });

export interface RequestCounts {
  readonly total: number;
  readonly byProcessor: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

const censusShape = z.object({
  total: z.int().nonnegative(),
  byProcessor: z.record(z.string(), z.record(z.string(), z.int().nonnegative())),
});

export const capturedRequests = async (from: string = CENSUS_FILE): Promise<RequestCounts> => {
  const contents = await readCaptured(from);

  try {
    return censusShape.parse(JSON.parse(contents));
  } catch (error) {
    throw new Error(`${basename(from)} is not a reference census: JSON with a total and a count per operation.`, {
      cause: error,
    });
  }
};

const byName = <T>(entries: [string, T][]): Record<string, T> =>
  Object.fromEntries(entries.sort(([one], [other]) => (one < other ? -1 : 1)));

export const requestsOf = (run: ReferenceRun): RequestCounts => ({
  total: run.totalRequests,
  byProcessor: byName(run.requests.map(({ processor, operations }) => [processor, byName(Object.entries(operations))])),
});

export const apiRequests = (count: number): string => `${count} API request${count === 1 ? '' : 's'}`;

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
  await rm(expected, { recursive: true, force: true });
  await mkdir(expected, { recursive: true });
  await Promise.all([
    ...[...run.published].map(([file, content]) => writeFile(join(expected, `${file}.json`), content)),
    // Formatted as prettier would: this file is not in `.prettierignore`, so any other way leaves `pnpm lint` red.
    writeFile(census, `${JSON.stringify(requestsOf(run), null, 2)}\n`),
  ]);
};

const keysOf = (...records: Readonly<Record<string, unknown>>[]): string[] =>
  [...new Set(records.flatMap((record) => Object.keys(record)))].sort();

export const requestChanges = (recorded: RequestCounts, observed: RequestCounts): string[] => [
  ...keysOf(recorded.byProcessor, observed.byProcessor).flatMap((processor) => {
    const [was, is] = [recorded.byProcessor[processor] ?? {}, observed.byProcessor[processor] ?? {}];

    return keysOf(was, is).flatMap((operation) =>
      describeChange(`The ${processor} processor's ${operation}`, was[operation] ?? 0, is[operation] ?? 0),
    );
  }),
  ...describeChange('The reference run', recorded.total, observed.total),
];
