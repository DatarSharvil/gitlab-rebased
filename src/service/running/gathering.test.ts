import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import { WITHOUT_THE_GRAPH } from '~/cli/published_files';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { gatherInBrowser } from '../gather/gathering';
import { reportIn } from '../gather/sending';
import type { Whose } from '../gather/shelf';
import { meters } from '../metrics/meters';
import { PAGES_VERSION, readReport } from '../serving/reports';
import type { ServiceAccount } from '../serving/serviceAccount';
import { type GatherRun, openStore, type Store } from '../serving/store';
import { accountIn } from '../serving/viewing';
import { aStore, EVERY_RUN, NO_PAGES } from '../testing/memoryStore';
import { scraped } from '../testing/scraped';
import { aShelf } from '../testing/shelfDouble';
import { writtenLines } from '../testing/stdout';
import { onOneSchema } from '../testing/storeDouble';
import { gatherAsAsked, gatherOnServer, NO_REPORT_TO_GRAPH, REPORT_REPLACED, type RunOf } from './gathering';

const OF: RunOf = { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year };

const GRAPH_OF: RunOf = { ...OF, graph: true };

const YEAR = String(WORLD.year);

const IN_A_BROWSER: Whose = {
  account: accountIn(THE_SUBJECT_ID) ?? 0,
  username: WORLD.username,
  year: WORLD.year,
  instanceUrl: WORLD.instanceUrl,
};

const AT = Date.parse('2027-01-02T03:04:05.000Z');

const STEP_MS = 100;

const stepping = (): (() => number) => {
  let read = 0;

  return () => AT + ++read * STEP_MS;
};

const REFUSED = new ApiRequestError('The instance would not answer this run', { status: 403 });

const refusing = (): GitLabTransport => ({
  gql: () => Promise.reject(REFUSED),
  rest: () => Promise.reject(REFUSED),
});

const watching = (): { store: Store; kept: GatherRun[] } => {
  const store = aStore();
  const kept: GatherRun[] = [];

  return {
    store: {
      ...store,
      keep: async (run) => {
        kept.push(run);
        await store.keep(run);
      },
    },
    kept,
  };
};

const ran = async (of: RunOf = OF, through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE)) => {
  const { store, kept } = watching();
  const { run, cost } = await gatherOnServer(of, through, store, stepping());

  return { run, cost, store, kept };
};

const inABrowser = async (through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE)) =>
  gatherInBrowser(IN_A_BROWSER, through, aShelf(), () => undefined);

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

describe('a gather run on the server', () => {
  it('stores the report it collected but the graph, at the account the instance answered for and the year it was told', async () => {
    const { store, cost } = await ran();
    const held = await store.find(WORLD.username, YEAR);

    expect(held?.subjectId).toBe(THE_SUBJECT_ID);
    expect(Object.keys(held?.report as object).sort()).toEqual([...WITHOUT_THE_GRAPH].sort());
    expect(cost?.requests.map(({ processor }) => processor)).not.toContain('network_graph');
  });

  it('records what the run recorded about itself, the report carrying none of it', async () => {
    const { store, run } = await ran();

    expect((await store.find(WORLD.username, YEAR))?.provenance).toEqual({
      instanceUrl: WORLD.instanceUrl,
      gatheredAt: run.endedAt,
    });
  });

  it('keeps the run as each record set arrives, so what is watching it sees it fill', async () => {
    const { kept, run } = await ran();
    const arriving = WITHOUT_THE_GRAPH.map((_file, set) => set + 1);

    expect(kept.map(({ sets }) => sets)).toEqual([0, ...arriving, WITHOUT_THE_GRAPH.length]);
    expect(kept.every(({ id }) => id === run.id)).toBe(true);
    expect(kept.filter(({ endedAt }) => endedAt !== undefined)).toHaveLength(1);
  });

  it('is read by another connection while it is still going, not merely once it is over', async () => {
    await onOneSchema(async (url) => {
      const gathering = openStore(url);
      const watching = openStore(url);
      const seen: number[] = [];
      const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
      const reading = async <T>(send: () => Promise<T>): Promise<T> => {
        seen.push((await watching.runs(EVERY_RUN))[0]?.sets ?? -1);
        return send();
      };

      try {
        await gatherOnServer(
          OF,
          { gql: (q, v, s) => reading(() => double.gql(q, v, s)), rest: (u, s, a) => reading(() => double.rest(u, s, a)) }, // biome-ignore format: the records read a row at a time
          gathering,
          stepping(),
        );

        expect(Math.max(...seen)).toBeGreaterThan(0);
        expect(Math.max(...seen)).toBeLessThan(WITHOUT_THE_GRAPH.length);
        expect((await watching.runs(EVERY_RUN))[0]).toMatchObject({ sets: WITHOUT_THE_GRAPH.length });
      } finally {
        await watching.close();
        await gathering.close();
      }
    });
  });

  it('is recorded as over once its report is stored, and not before', async () => {
    const { run, cost, store } = await ran();

    expect([run.startedAt, run.endedAt]).toEqual([
      new Date(AT + STEP_MS).toISOString(),
      new Date(AT + 2 * STEP_MS).toISOString(),
    ]);
    expect(run.failure).toBeUndefined();
    expect(await store.runs(EVERY_RUN)).toEqual([run]);
    expect(cost?.totalRequests).toBeGreaterThan(0);
  });

  it('records a run whose report it stored as stored, even where the store would not let go of its saved sets', async () => {
    const store = aStore();
    const { run } = await gatherOnServer(
      OF,
      gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
      { ...store, dropSets: () => Promise.reject(new Error('The store did not answer')) },
      stepping(),
    );

    expect(run.failure).toBeUndefined();
    expect(await store.find(WORLD.username, YEAR)).toBeDefined();
  });

  it('records a run that stopped as stopped, with the reason it stopped', async () => {
    const { run, store, cost } = await ran(OF, refusing());

    expect(run.failure).toBe(REFUSED.message);
    expect(run.endedAt).toBeDefined();
    expect(cost).toBeUndefined();
    expect(await store.runs(EVERY_RUN)).toEqual([run]);
  });

  it('stores no report for one that stopped, a page being better absent than a record set short', async () => {
    const { store } = await ran(OF, refusing());

    expect(await store.find(WORLD.username, YEAR)).toBeUndefined();
  });
});

describe('what a server run writes when it ends', () => {
  const ended = () => written.filter(({ message }) => message === 'Gather ended');

  it('is one line for a run whose report it stored: the run, and what it cost as numbers', async () => {
    const { run, cost } = await ran();

    expect(ended()).toEqual([
      {
        time: expect.any(String),
        severity: 'INFO',
        message: 'Gather ended',
        correlation_id: expect.any(String),
        run_id: run.id,
        outcome: 'stored',
        sets: WITHOUT_THE_GRAPH.length,
        requests: cost?.totalRequests,
        elapsed_s: STEP_MS / 1000,
      },
    ]);
  });

  it('is one line for a run that stopped, naming the processor it stopped in, how far it got and why', async () => {
    const { run } = await ran(OF, refusing());

    expect(ended()).toEqual([
      expect.objectContaining({
        severity: 'ERROR',
        run_id: run.id,
        outcome: 'stopped',
        failed_in: 'run_capabilities',
        stopped_while: 'gathering',
        sets: 0,
        requests: expect.any(Number),
        error_type: 'Error',
        error_message: [
          'Failed to process run_capabilities',
          '  caused by: Failed to fetch GQL (ProbeIssueWeight) after 1 attempts',
          `    caused by: ${REFUSED.message}`,
        ].join('\n'),
      }),
    ]);
    expect(ended()[0].requests).toBeGreaterThan(0);
  });

  it('says why a run stopped while gathering through the scrubbing every failure goes through', async () => {
    const naming = new ApiRequestError(`GET ${WORLD.instanceUrl}/api/v4/users?username=${WORLD.username} failed`, {
      status: 403,
    });

    await ran(OF, { gql: () => Promise.reject(naming), rest: () => Promise.reject(naming) });

    expect(ended()[0]).toMatchObject({ outcome: 'stopped' });
    expect(ended()[0].error_message).toContain(`caused by: GET ${WORLD.instanceUrl} failed`);
    expect(JSON.stringify(ended())).not.toContain(WORLD.username);
  });

  it('says a run that gathered every set stopped saving the report, and what the store said', async () => {
    const store = aStore();
    const refused = new Error('null value in column "token_owner" of relation "reports" violates not-null constraint');
    await gatherOnServer(OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), { ...store, write: () => Promise.reject(refused) }, stepping()); // biome-ignore format: one run a line

    expect(ended()).toEqual([
      expect.objectContaining({
        outcome: 'stopped',
        sets: WITHOUT_THE_GRAPH.length,
        stopped_while: 'saving the report',
        error_type: 'Error',
        error_message: refused.message,
      }),
    ]);
    expect(ended()[0]).not.toHaveProperty('failed_in');
  });

  it('names nobody whose work it read for a run that stopped at a project it had read, the run’s row saying why', async () => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const naming = (asked: string) => WORLD.projects.some(({ fullPath }) => asked.includes(fullPath) || asked.includes(encodeURIComponent(fullPath))); // biome-ignore format: one check a line
    const failing = new ApiRequestError('400 Bad Request — 400 Bad request', { status: 400 });
    const { run } = await ran(OF, {
      gql: (query, variables, signal) => (naming(JSON.stringify(variables)) ? Promise.reject(failing) : double.gql(query, variables, signal)), // biome-ignore format: one double a line
      rest: (url, signal, auth) => (naming(url) ? Promise.reject(failing) : double.rest(url, signal, auth)),
    });

    expect(ended()[0]).toMatchObject({ outcome: 'stopped', error_message: expect.stringContaining(failing.message) });
    expect(run.failure).toBe(failing.message);
    expect(JSON.stringify(written)).not.toContain(WORLD.username);
    for (const { fullPath } of WORLD.projects) expect(JSON.stringify(written)).not.toContain(fullPath);
  });

  it('names nobody whose work it read, the row its run id points at being where that is', async () => {
    await ran();

    expect(written).toHaveLength(1);
    expect(JSON.stringify(written)).not.toContain(WORLD.username);
    for (const { fullPath } of WORLD.projects) expect(JSON.stringify(written)).not.toContain(fullPath);
  });
});

describe('what a server run counts', () => {
  const counting = async (through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE)) => {
    const counted = meters();
    const { cost } = await gatherOnServer(OF, through, aStore(), stepping(), counted);

    return { cost, read: (series: string) => scraped(counted, series) };
  };

  const failingOnce = (): GitLabTransport => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    let failed = false;
    const once = <T>(send: () => Promise<T>): Promise<T> => {
      if (failed) return send();
      failed = true;
      return Promise.reject(new ApiRequestError('Statement timeout', { status: 503, retryAfterMs: 0 }));
    };

    return { gql: (q, v, s) => once(() => double.gql(q, v, s)), rest: (u, s, a) => once(() => double.rest(u, s, a)) };
  };

  it('counts a run whose report it stored as stored, and each processor’s requests as the census charged them', async () => {
    const { cost, read } = await counting();
    const issues = cost?.requests.find(({ processor }) => processor === 'issues')?.requests;

    expect(await read('rebased_gathers_total{outcome="stored"}')).toBe(1);
    expect(issues).toBeGreaterThan(0);
    expect(await read('rebased_gather_requests_total{processor="issues"}')).toBe(issues);
  });

  it('counts a run that stopped as stopped, the processor it failed in, and what it spent before it did', async () => {
    const { read } = await counting(refusing());

    expect(await read('rebased_gathers_total{outcome="stopped"}')).toBe(1);
    expect(await read('rebased_gather_processor_failures_total{processor="run_capabilities"}')).toBe(1);
    expect(await read('rebased_gather_requests_total{processor="run_capabilities"}')).toBeGreaterThan(0);
  });

  it('counts a request sent again after the instance failed it as a retry of the processor that sent it', async () => {
    const { read } = await counting(failingOnce());

    expect(await read('rebased_gather_retries_total{processor="run_capabilities"}')).toBe(1);
    expect(await read('rebased_gathers_total{outcome="stored"}')).toBe(1);
  });

  it('counts no retry where the instance refused what it will always refuse, the client asking once', async () => {
    const counted = meters();

    await gatherOnServer(OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), aStore(), stepping(), counted);

    expect(await counted.exposition()).not.toMatch(/^rebased_gather_retries_total\{.*\} [1-9]/m);
  });
});

describe('what a server run says for itself while it runs', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('says nothing, the log it would say it in being read by nobody the run is about', async () => {
    await ran();

    for (const said of [console.log, console.info, console.warn, console.error]) {
      expect(vi.mocked(said).mock.calls).toEqual([]);
    }
  });
});

describe('a gather the command line asked for', () => {
  const AS_ASKED = { username: WORLD.username, year: WORLD.year };

  const theServiceAccount: ServiceAccount = {
    transport: gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
    instanceUrl: WORLD.instanceUrl,
    expiresAt: null,
  };

  const opening = (store: Store = aStore()) => {
    const counted = { opened: 0, closed: 0 };

    return {
      counted,
      open: (): Store => {
        counted.opened += 1;

        return {
          ...store,
          close: async () => {
            counted.closed += 1;
          },
        };
      },
    };
  };

  it('gathers the subject’s public work as the service account, stores the run, and closes the store', async () => {
    const store = aStore();
    const { counted, open } = opening(store);
    const { run } = await gatherAsAsked(AS_ASKED, theServiceAccount, open);

    expect(await store.runs(EVERY_RUN)).toEqual([expect.objectContaining({ ...AS_ASKED, year: YEAR, id: run.id })]);
    expect((await store.find(WORLD.username, YEAR))?.report).toMatchObject({
      run_capabilities: { privateWork: false },
    });
    expect(counted.closed).toBe(1);
  });

  it('waits out a 429 with no queue to pause it, and stores the year', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: AT });
    const limited = { every: 5, times: 1, headers: () => ({ 'retry-after': '60' }) };
    const store = aStore();
    const transport = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: limited });

    try {
      const running = gatherAsAsked(AS_ASKED, { ...theServiceAccount, transport }, opening(store).open);

      await vi.advanceTimersByTimeAsync(60_000);
      expect((await running).run.failure).toBeUndefined();
      expect(await store.find(WORLD.username, YEAR)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails saying why where the service account is withheld, and opens no store', async () => {
    const { counted, open } = opening();

    await expect(gatherAsAsked(AS_ASKED, { withheld: 'member of a group' }, open)).rejects.toThrow('member of a group');
    expect(counted.opened).toBe(0);
  });
});

describe('a server run and a browser run of one subject', () => {
  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('collect the same report, set for set and record for record, once the server has gathered the graph', async () => {
    const { store } = await ran();

    await gatherOnServer(GRAPH_OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, stepping());
    const collected = reportIn(await inABrowser());

    const stored = await store.find(WORLD.username, YEAR);

    expect(collected).toBeDefined();
    expect(stored && (await readReport(stored)).report).toEqual(JSON.parse(JSON.stringify(collected)));
  });
});

describe('a graph run on the server', () => {
  const firstRun = async () => {
    const store = aStore();

    await gatherOnServer(OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, stepping());
    return store;
  };

  it('asks for the graph alone and stores it beside the report, with when it was gathered, leaving the report be', async () => {
    const store = await firstRun();
    const before = await store.find(WORLD.username, YEAR);
    const { run, cost } = await gatherOnServer(GRAPH_OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, stepping());
    const after = await store.find(WORLD.username, YEAR);

    expect(cost?.requests.map(({ processor }) => processor)).toEqual(['network_graph']);
    expect(run.failure).toBeUndefined();
    expect(run.sets).toBe(1);
    expect(after?.report).toEqual(before?.report);
    expect(after?.provenance).toEqual(before?.provenance);
    expect(after?.graph?.gatheredAt).toBe(run.endedAt);
  });

  it('stores the data of every page with the report, and Impact’s again with the graph', async () => {
    const store = await firstRun();
    const impact = async () => (await store.pageOf(WORLD.username, YEAR, 'impact'))?.page;
    const before = await impact();

    await gatherOnServer(GRAPH_OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, stepping());
    const graph = (await store.find(WORLD.username, YEAR))?.graph?.graph;

    expect((await store.pageOf(WORLD.username, YEAR, 'code'))?.page?.version).toBe(PAGES_VERSION);
    expect(before).toEqual(expect.objectContaining({ version: PAGES_VERSION, computed: expect.objectContaining({ requestsForAGraph: expect.any(Number) }) })); // biome-ignore format: one assertion a line
    expect(await impact()).toEqual({ version: PAGES_VERSION, computed: { data: expect.objectContaining({ networkGraph: graph }) } }); // biome-ignore format: one assertion a line
  });

  it('stops where the store holds no report of the year, gathering nothing', async () => {
    const store = aStore();
    const { run, cost } = await gatherOnServer(GRAPH_OF, gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, stepping());

    expect(run.failure).toBe(NO_REPORT_TO_GRAPH);
    expect(cost).toBeUndefined();
    expect(await store.find(WORLD.username, YEAR)).toBeUndefined();
  });

  it('stores no graph over a report of the year gathered again while it ran', async () => {
    const store = await firstRun();
    const stored = await store.find(WORLD.username, YEAR);
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    let replaced = false;
    const replacing = async <T>(send: () => Promise<T>): Promise<T> => {
      if (!replaced && stored !== undefined) {
        replaced = true;
        await store.write({ ...stored, provenance: { ...stored.provenance, gatheredAt: new Date(AT + 60_000).toISOString() } }, NO_PAGES); // biome-ignore format: one report a line
      }
      return send();
    };
    const { run } = await gatherOnServer(
      GRAPH_OF,
      { gql: (q, v, s) => replacing(() => double.gql(q, v, s)), rest: (u, s, a) => replacing(() => double.rest(u, s, a)) }, // biome-ignore format: one double a line
      store,
      stepping(),
    );

    expect(run.failure).toBe(REPORT_REPLACED);
    expect((await store.find(WORLD.username, YEAR))?.graph).toBeUndefined();
  });
});
