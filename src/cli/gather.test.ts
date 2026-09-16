import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type GitLabTransport } from './client';
import { describeRun, gather, type RunCost } from './gather';
import { Logger } from './logger';
import { PUBLISHED_FILES } from './published_data';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from './testing/gitlab_double';
import { WORLD } from './testing/world';

const configFor = (outputPath: string, publicOnly = false) => ({
  instanceUrl: WORLD.instanceUrl,
  username: WORLD.username,
  year: WORLD.year,
  outputPath,
  publicOnly,
});

describe('a gather', () => {
  let outputPath: string;

  beforeAll(() => {
    // The pipeline narrates itself to the console, and each processor builds its own logger.
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await rm(outputPath, { recursive: true, force: true });
  });

  // A request reaching past the transport is one the double never answered and the census never counted.
  it('drives the whole pipeline through the transport it is handed, and through nothing else', async () => {
    outputPath = await mkdtemp(join(tmpdir(), 'rebased-gather-'));
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    let asked = 0;
    const watched: GitLabTransport = {
      gql: (query, variables, signal) => {
        asked++;
        return double.gql(query, variables, signal);
      },
      rest: (url, signal, auth) => {
        asked++;
        return double.rest(url, signal, auth);
      },
    };

    const cost = await gather(watched, configFor(outputPath), new Logger());

    expect(asked).toBe(cost.totalRequests);
    expect((await readdir(outputPath)).sort()).toEqual(PUBLISHED_FILES.map((file) => `${file}.json`).sort());
  });
});

// The record families mark a redacted record `private`, the graph's nodes `isPrivate`; both are counted,
// because a walk that knows one spelling is a walk that passes on the family using the other.
const redactedRecordsIn = (value: unknown): number => {
  if (Array.isArray(value)) {
    return value.reduce<number>((found, element) => found + redactedRecordsIn(element), 0);
  }
  if (value === null || typeof value !== 'object') {
    return 0;
  }
  const record = value as Record<string, unknown>;
  const itself = record.private === true || record.isPrivate === true ? 1 : 0;

  return Object.values(record).reduce<number>((found, nested) => found + redactedRecordsIn(nested), itself);
};

/** A bucket named for the half it carries, so one reader serves all three families. */
const bucketsOf = (family: unknown): { open: unknown[]; redacted: unknown[] } => {
  const record = family as Record<string, unknown[]>;
  const named = (half: 'public' | 'private') => Object.entries(record).find(([key]) => key.startsWith(half))?.[1] ?? [];

  return { open: named('public'), redacted: named('private') };
};

const RECORD_FAMILIES = [
  'issues',
  'epics',
  'authored_merge_requests',
  'reviewed_merge_requests',
  'assigned_merge_requests',
] as const;

describe('a gather told to collect public work alone', () => {
  // Every directory a run made, because a test comparing two runs holds two of them open at once.
  const written: string[] = [];

  beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await Promise.all(written.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  const run = async (publicOnly: boolean) => {
    const outputPath = await mkdtemp(join(tmpdir(), 'rebased-gather-'));
    written.push(outputPath);
    await gather(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), configFor(outputPath, publicOnly), new Logger());

    const files = await Promise.all(
      PUBLISHED_FILES.map(async (file) => [file, JSON.parse(await readFile(join(outputPath, `${file}.json`), 'utf8'))]),
    );
    return Object.fromEntries(files) as Record<string, unknown>;
  };

  // Vacuous unless the same world redacts something, which is what the second expectation holds.
  it('writes not one redacted record, where an ordinary run writes many', async () => {
    expect(redactedRecordsIn(await run(true))).toBe(0);
    expect(redactedRecordsIn(await run(false))).toBeGreaterThan(0);
  });

  it('says so in the capability record, so a page can stand in for what it left out', async () => {
    expect((await run(true)).run_capabilities).toMatchObject({ privateWork: false });
    expect((await run(false)).run_capabilities).toMatchObject({ privateWork: true });
  });

  // Measured against a real subject before it was written down: the flag took 657 records out of
  // the private buckets and left all 853 public ones, byte for byte. Nothing else asserts that the
  // flag reaches only one of the two halves, so a run dropping public work would pass every test above.
  it('leaves the public bucket exactly as an ordinary run writes it', async () => {
    const [withheld, ordinary] = [await run(true), await run(false)];

    for (const family of RECORD_FAMILIES) {
      expect(bucketsOf(withheld[family]).open).toEqual(bucketsOf(ordinary[family]).open);
    }

    // Not per family: the world leaves one of them with nothing public, and a run of empty arrays
    // would satisfy every equality above.
    const published = RECORD_FAMILIES.reduce((count, family) => count + bucketsOf(ordinary[family]).open.length, 0);
    expect(published).toBeGreaterThan(0);
  });

  it('still publishes the public work, so the year is not empty', async () => {
    expect((await run(true)).authored_merge_requests).toMatchObject({
      publicMergeRequests: expect.arrayContaining([expect.anything()]),
    });
  });
});

describe('the report on what a run cost', () => {
  const cost: RunCost = {
    requests: [
      { processor: 'issues', requests: 100 },
      { processor: 'epics', requests: 7 },
    ],
    totalRequests: 107,
    occupancy: { mean: 4.25, elapsedMs: 1234.6 },
  };

  // Exact, because the column is the report: as wide as the total, so the counts line up under one another.
  it('leads with the totals, then one aligned row per processor', () => {
    expect(describeRun(cost)).toEqual([
      `107 API requests over 1235ms, at a mean of 4.25 of ${GitLabApiClient.CONCURRENCY} concurrent`,
      '  100  issues',
      '    7  epics',
    ]);
  });
});
