import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { asyncLocalScope } from './async_scope';
import { GitLabApiClient, type GitLabTransport, type Heard } from './client';
import { describeRun, gather, type RunCost } from './gather';
import { PUBLISHED_FILES } from './published_data';
import { aPause, aPauseSaying, type Pause } from './rate_limit';
import { ConsoleLogger } from './run/logger';
import { ApiRequestError } from './run/request_failure';
import { toDirectory, toMemory } from './run/sink';
import { type DoubleOptions, gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from './testing/gitlab_double';
import { mostInAMinute } from './testing/most_in_a_minute';
import { silentLogger } from './testing/silent_logger';
import { WORLD } from './testing/world';
import { verifyToken } from './token';

const configFor = (publicOnly = false) => ({
  instanceUrl: WORLD.instanceUrl,
  username: WORLD.username,
  year: WORLD.year,
  publicOnly,
});

describe('a gather', () => {
  let outputPath: string;

  beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await rm(outputPath, { recursive: true, force: true });
  });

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

    const cost = await gather({
      transport: watched,
      config: configFor(),
      sink: toDirectory(outputPath),
      logger: new ConsoleLogger(),
      scope: asyncLocalScope(),
    });

    expect(asked).toBe(cost.totalRequests);
    expect((await readdir(outputPath)).sort()).toEqual(PUBLISHED_FILES.map((file) => `${file}.json`).sort());
  });
});

const redactedRecordsIn = (value: unknown): number => {
  if (Array.isArray(value)) {
    return value.reduce<number>((found, element) => found + redactedRecordsIn(element), 0);
  }
  if (value === null || typeof value !== 'object') {
    return 0;
  }
  const record = value as Record<string, unknown>;
  const itself = record.private === true ? 1 : 0;

  return Object.values(record).reduce<number>((found, nested) => found + redactedRecordsIn(nested), itself);
};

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
  beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  const run = async (publicOnly: boolean) => {
    const sink = toMemory();
    await gather({
      transport: gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
      config: configFor(publicOnly),
      sink,
      logger: new ConsoleLogger(),
      scope: asyncLocalScope(),
    });

    return sink.report();
  };

  it('writes not one redacted record, where an ordinary run writes many', async () => {
    expect(redactedRecordsIn(await run(true))).toBe(0);
    expect(redactedRecordsIn(await run(false))).toBeGreaterThan(0);
  });

  it('says so in the capability record, so a page can stand in for what it left out', async () => {
    expect((await run(true)).run_capabilities).toMatchObject({ privateWork: false });
    expect((await run(false)).run_capabilities).toMatchObject({ privateWork: true });
  });

  it('leaves the public bucket exactly as an ordinary run writes it', async () => {
    const [withheld, ordinary] = [await run(true), await run(false)];

    for (const family of RECORD_FAMILIES) {
      expect(bucketsOf(withheld[family]).open).toEqual(bucketsOf(ordinary[family]).open);
    }

    const published = RECORD_FAMILIES.reduce((count, family) => count + bucketsOf(ordinary[family]).open.length, 0);
    expect(published).toBeGreaterThan(0);
  });
});

const LIMITED_FROM = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

const settled = async <T>(running: Promise<T>): Promise<T> => {
  let done = false;
  const watched = running.finally(() => {
    done = true;
  });

  while (!done) await vi.advanceTimersToNextTimerAsync();
  return watched;
};

describe('a paced gather', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: LIMITED_FROM });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const CEILING = 10;

  const paced = async (pause: Pause, answering: Record<string, string> = {}) => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const sent: number[] = [];
    const sending = <T>(send: () => Promise<T>, heard?: Heard): Promise<T> => {
      sent.push(Date.now());
      return send().then((answer) => {
        heard?.(new Headers(answering));
        return answer;
      });
    };

    await settled(
      gather({
        transport: {
          gql: (query, variables, signal, heard) => sending(() => double.gql(query, variables, signal), heard),
          rest: (url, signal, auth, heard) => sending(() => double.rest(url, signal, auth), heard),
        },
        pause,
        config: configFor(),
        sink: toMemory(),
        logger: silentLogger(),
        scope: asyncLocalScope(),
      }),
    );

    return sent;
  };

  it('sends no more than its ceiling in any minute', async () => {
    const sent = await paced(aPause({ perMinute: CEILING }));

    expect(sent.length).toBeGreaterThan(CEILING);
    expect(mostInAMinute(sent)).toBe(CEILING);
  });

  it.each([
    ['lowers it to nine tenths of a lower RateLimit-Limit', 90, '20', 18],
    ['never raises it for a higher one', CEILING, '2000', CEILING],
  ])('%s', async (_case, perMinute, limit, most) => {
    expect(mostInAMinute(await paced(aPause({ perMinute }), { 'ratelimit-limit': limit }))).toBe(most);
  });

  it('sends nothing more until GitLab’s limit resets once it says fewer are left than could be in flight', async () => {
    const resets = LIMITED_FROM + 90_000;
    const sent = await paced(aPause({ perMinute: CEILING }), {
      'ratelimit-remaining': String(GitLabApiClient.CONCURRENCY - 1),
      'ratelimit-resettime': new Date(resets).toUTCString(),
    });

    expect(sent.filter((at) => at > LIMITED_FROM && at < resets)).toEqual([]);
  });
});

describe('a gather GitLab answers 429s to', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: LIMITED_FROM });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const run = async (limits?: DoubleOptions['rateLimited'], perMinute?: number) => {
    const double = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: limits });
    const happened: { readonly what: 'sent' | 'limited'; readonly at: number }[] = [];
    const watching = <T>(send: () => Promise<T>): Promise<T> => {
      happened.push({ what: 'sent', at: Date.now() });
      return send().catch((cause: unknown) => {
        if (cause instanceof ApiRequestError && cause.status === 429)
          happened.push({ what: 'limited', at: Date.now() });
        throw cause;
      });
    };
    const sink = toMemory();
    const logger = silentLogger();
    const cost = await settled(
      gather({
        transport: {
          gql: (query, variables, signal) => watching(() => double.gql(query, variables, signal)),
          rest: (url, signal, auth) => watching(() => double.rest(url, signal, auth)),
        },
        pause: aPauseSaying(logger, perMinute),
        config: configFor(),
        sink,
        logger,
        scope: asyncLocalScope(),
      }),
    );

    return { report: sink.report(), cost, happened, warnings: logger.warnings };
  };

  it.each([
    ['an hour of Retry-After', () => ({ 'retry-after': '3600' })],
    ['RateLimit-ResetTime alone', (at: number) => ({ 'ratelimit-resettime': new Date(at + 90_000).toUTCString() })],
    ['no header at all', () => ({})],
  ])(
    'publishes and costs what a gather it answers none to does, given %s, plus its repeats',
    async (_case, headers) => {
      const unlimited = await run();
      const limited = await run({ every: 5, times: 3, headers });

      expect(limited.happened.filter(({ what }) => what === 'limited')).toHaveLength(3);
      expect(limited.report).toEqual(unlimited.report);
      expect(limited.cost.requests).toEqual(unlimited.cost.requests);
      expect([unlimited.cost.repeated, limited.cost.repeated]).toEqual([0, 3]);
    },
  );

  it('sends no request while a 429 to any of them holds, paced as it is, and says until when it waits', async () => {
    const limits = { every: 5, times: 3, headers: () => ({ 'retry-after': '3600' }) };
    const { happened, warnings } = await run(limits, 10);
    let holdsUntil = 0;

    for (const { what, at } of happened) {
      if (what === 'limited') holdsUntil = Math.max(holdsUntil, at + AN_HOUR_MS);
      else expect(at).toBeGreaterThanOrEqual(holdsUntil);
    }
    expect(warnings).toContain("Waiting 3600s for GitLab's rate limit, until 04:04:05 UTC");
  });

  it('waits out a 429 to the token check, holding the gather it hands its pause to as long', async () => {
    const limitedOnce = { every: 1, times: 1, headers: () => ({ 'retry-after': '3600' }) };
    const checked = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: limitedOnce });
    const gathered = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const sent: number[] = [];
    const sending = <T>(send: () => Promise<T>): Promise<T> => {
      sent.push(Date.now());
      return send();
    };
    const logger = silentLogger();
    const pause = aPauseSaying(logger);
    const checking = verifyToken(new GitLabApiClient(logger, pause.through(checked)), configFor(), logger); // biome-ignore format: one check a line

    await vi.advanceTimersByTimeAsync(0);
    const gathering = gather({
      transport: {
        gql: (query, variables, signal) => sending(() => gathered.gql(query, variables, signal)),
        rest: (url, signal, auth) => sending(() => gathered.rest(url, signal, auth)),
      },
      pause,
      config: configFor(),
      sink: toMemory(),
      logger,
      scope: asyncLocalScope(),
    });

    const [owner] = await settled(Promise.all([checking, gathering]));

    expect(owner).toBe(WORLD.username);
    expect(Math.min(...sent)).toBeGreaterThanOrEqual(LIMITED_FROM + AN_HOUR_MS);
    expect(logger.warnings.filter((said) => said.startsWith('Waiting'))).toEqual([
      "Waiting 3600s for GitLab's rate limit, until 04:04:05 UTC",
    ]);
  });
});

describe('the report on what a run cost', () => {
  const cost: RunCost = {
    requests: [
      { processor: 'issues', requests: 100, operations: { 'GQL (IssueComments)': 99, 'REST /projects/:project': 1 } },
      { processor: 'epics', requests: 7, operations: { 'GQL (GetEpics)': 7 } },
    ],
    totalRequests: 107,
    repeated: 3,
    occupancy: { mean: 4.25, elapsedMs: 1234.6 },
  };

  it('leads with the totals, then one aligned row per processor and per operation within it', () => {
    expect(describeRun(cost)).toEqual([
      `107 API requests and 3 repeated after a 429, over 1235ms, at a mean of 4.25 of ${GitLabApiClient.CONCURRENCY} concurrent`,
      '  100  issues',
      '   99    GQL (IssueComments)',
      '    1    REST /projects/:project',
      '    7  epics',
      '    7    GQL (GetEpics)',
    ]);
  });
});
