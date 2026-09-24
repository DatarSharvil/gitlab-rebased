import { SpanStatusCode } from '@opentelemetry/api';
import type { ReadableSpan } from '@opentelemetry/sdk-trace';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { EVERY_SET, gatherInBrowser } from '../gather/gathering';
import { reportIn } from '../gather/sending';
import type { Whose } from '../gather/shelf';
import { meters } from '../metrics/meters';
import { type GatherRun, openStore, type Store } from '../serving/store';
import { accountIn } from '../serving/viewing';
import { aStore } from '../testing/memoryStore';
import { readable, recordedSpans } from '../testing/recordedSpans';
import { scraped } from '../testing/scraped';
import { aShelf } from '../testing/shelfDouble';
import { writtenLines } from '../testing/stdout';
import { onOneSchema } from '../testing/storeDouble';
import { gatherAsAsked, gatherOnServer } from './gathering';

const OF: Omit<ETLConfig, 'token'> = {
  instanceUrl: WORLD.instanceUrl,
  username: WORLD.username,
  year: WORLD.year,
  publicOnly: false,
};

const YEAR = String(WORLD.year);

/** The same subject, gathered the other way: the world is one account's, and so is a report of it. */
const IN_A_BROWSER: Whose = {
  account: accountIn(THE_SUBJECT_ID) ?? 0,
  username: WORLD.username,
  year: WORLD.year,
  instanceUrl: WORLD.instanceUrl,
};

const AT = Date.parse('2027-01-02T03:04:05.000Z');

/** A step per reading, so every instant a run records is one the case chose. */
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

/** The store, and every state of the run it was handed: the upsert keeps one row, a watcher sees each. */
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

const ran = async (
  of: Omit<ETLConfig, 'token'> = OF,
  through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
) => {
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
  it('stores the report it collected, at the account the instance answered for and the year it was told', async () => {
    const { store } = await ran();
    const held = await store.find(WORLD.username, YEAR);

    expect(held?.subjectId).toBe(THE_SUBJECT_ID);
    expect(Object.keys(held?.report as object).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('records what the run recorded about itself, the report carrying none of it', async () => {
    const { store, run } = await ran();

    expect((await store.find(WORLD.username, YEAR))?.provenance).toEqual({
      instanceUrl: WORLD.instanceUrl,
      gatheredAt: run.endedAt,
      tokenOwner: 'subject',
    });
  });

  it('records a run that read the public half alone as one whose token was not the subject’s', async () => {
    const { store } = await ran({ ...OF, publicOnly: true });

    expect((await store.find(WORLD.username, YEAR))?.provenance.tokenOwner).toBe('other');
  });

  it('keeps the run as each record set arrives, so what is watching it sees it fill', async () => {
    const { kept, run } = await ran();
    const arriving = PUBLISHED_FILES.map((_file, set) => set + 1);

    expect(kept.map(({ sets }) => sets)).toEqual([0, ...arriving, EVERY_SET]);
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
        seen.push((await watching.runs())[0]?.sets ?? -1);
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
        expect(Math.max(...seen)).toBeLessThan(EVERY_SET);
        expect((await watching.runs())[0]).toMatchObject({ sets: EVERY_SET });
      } finally {
        await watching.close();
        await gathering.close();
      }
    });
  });

  // Once at each end and never per set: a run records when it started and when it stopped being one.
  it('is recorded as over once its report is stored, and not before', async () => {
    const { run, cost, store } = await ran();

    expect([run.startedAt, run.endedAt]).toEqual([
      new Date(AT + STEP_MS).toISOString(),
      new Date(AT + 2 * STEP_MS).toISOString(),
    ]);
    expect(run.failure).toBeUndefined();
    expect(await store.runs()).toEqual([run]);
    expect(cost?.totalRequests).toBeGreaterThan(0);
  });

  it('charges what it cost to the processors that spent it, this being a runtime with a context', async () => {
    const { cost } = await ran();

    expect(cost?.requests.map(({ processor }) => processor)).toContain('network_graph');
  });

  it('records a run that stopped as stopped, with the reason it stopped', async () => {
    const { run, store, cost } = await ran(OF, refusing());

    expect(run.failure).toBe(REFUSED.message);
    expect(run.endedAt).toBeDefined();
    expect(cost).toBeUndefined();
    expect(await store.runs()).toEqual([run]);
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
        sets: EVERY_SET,
        requests: cost?.totalRequests,
        elapsed_s: STEP_MS / 1000,
      },
    ]);
  });

  it('is one line for a run that stopped, naming the processor it stopped in and how far it got', async () => {
    const { run } = await ran(OF, refusing());

    expect(ended()).toEqual([
      expect.objectContaining({
        severity: 'ERROR',
        run_id: run.id,
        outcome: 'stopped',
        failed_in: 'run_capabilities',
        sets: 0,
        requests: expect.any(Number),
      }),
    ]);
    expect(ended()[0].requests).toBeGreaterThan(0);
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

  it('counts a run whose report it stored as stored, and each processor’s requests as the census charged them', async () => {
    const { cost, read } = await counting();
    const graph = cost?.requests.find(({ processor }) => processor === 'network_graph')?.requests;

    expect(await read('rebased_gathers_total{outcome="stored"}')).toBe(1);
    expect(graph).toBeGreaterThan(0);
    expect(await read('rebased_gather_requests_total{processor="network_graph"}')).toBe(graph);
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

    expect(await counted.exposition()).not.toMatch(/^rebased_gather_retries_total\{/m);
  });
});

describe('what a server run traces', () => {
  let spans: () => ReadableSpan[] = () => [];

  beforeEach(() => {
    spans = recordedSpans();
  });

  const processorOf = (span: ReadableSpan) => span.attributes['rebased.processor'];

  const traced = () => {
    const all = spans();
    const [run, ...more] = all.filter(({ parentSpanContext }) => parentSpanContext === undefined);
    const under = (parent: ReadableSpan) =>
      all.filter(({ parentSpanContext }) => parentSpanContext?.spanId === parent.spanContext().spanId);

    return { all, run, roots: more.length + 1, under };
  };

  it('is one trace: the run, a span per processor under it, and each request under the processor that sent it', async () => {
    const { cost } = await ran();
    const { all, run, roots, under } = traced();
    const processors = under(run);
    const graph = processors.find((span) => processorOf(span) === 'network_graph');

    expect(roots).toBe(1);
    expect(run.name).toBe('gather');
    expect(run.attributes).toEqual({ 'rebased.gather.outcome': 'stored' });
    expect(new Set(all.map((span) => span.spanContext().traceId)).size).toBe(1);
    expect(processors.map(processorOf)).toEqual(expect.arrayContaining(['run_capabilities', 'network_graph']));
    expect(graph && under(graph).length).toBe(
      cost?.requests.find(({ processor }) => processor === 'network_graph')?.requests,
    );
    for (const processor of processors) {
      expect(under(processor).every((request) => processorOf(request) === processorOf(processor))).toBe(true);
    }
  });

  it('marks a run that stopped as failed, and the processor and the request it stopped at, with the status the instance answered', async () => {
    await ran(OF, refusing());
    const { run, under } = traced();
    const [processor] = under(run).filter(({ status }) => status.code === SpanStatusCode.ERROR);

    expect(run.attributes).toEqual({ 'rebased.gather.outcome': 'stopped' });
    expect(run.status).toEqual({ code: SpanStatusCode.ERROR });
    expect(processorOf(processor)).toBe('run_capabilities');
    expect(under(processor).map(({ attributes, status }) => ({ attributes, status }))).toContainEqual({
      attributes: { 'rebased.processor': 'run_capabilities', 'http.response.status_code': 403 },
      status: { code: SpanStatusCode.ERROR },
    });
  });

  it('counts on a request sent again how many times it was sent before', async () => {
    await ran(OF, failingOnce());
    const [failed, resent] = spans().filter(({ attributes }) => attributes['http.response.status_code'] === 503 || attributes['http.request.resend_count'] !== undefined); // biome-ignore format: one predicate

    expect(failed.attributes).toEqual({ 'rebased.processor': 'run_capabilities', 'http.response.status_code': 503 });
    expect(resent.attributes).toEqual({ 'rebased.processor': 'run_capabilities', 'http.request.resend_count': 1 });
    expect(resent.status).toEqual({ code: SpanStatusCode.UNSET });
  });

  it.each([
    ['one that stored its report', () => ran()],
    ['one that stopped', () => ran(OF, refusing())],
  ])('names nobody whose work it read, in %s', async (_case, running) => {
    await running();
    const read = JSON.stringify(spans().map(readable));

    const ANSWERABLE = [
      'rebased.gather.outcome',
      'rebased.processor',
      'http.response.status_code',
      'http.request.resend_count',
    ];
    const keys = spans().flatMap(({ attributes }) => Object.keys(attributes));

    expect(keys).toContain('rebased.processor');
    expect(keys.filter((key) => !ANSWERABLE.includes(key))).toEqual([]);
    expect(spans().flatMap(({ events }) => events)).toEqual([]);
    expect(read).not.toContain(WORLD.username);
    expect(read).not.toContain(REFUSED.message);
    for (const { fullPath } of WORLD.projects) expect(read).not.toContain(fullPath);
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

  it('is silence the logger keeps rather than a run with nothing to say', async () => {
    await inABrowser();

    expect(vi.mocked(console.info).mock.calls.length).toBeGreaterThan(0);
  });
});

describe('a gather the command line asked for', () => {
  const A_TOKEN = 'a-token';

  /** One store, handed over as the script hands one over, with a count of the times it was asked for. */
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

  it('opens the instance the run is for with the token the command line gave, and reads with that', async () => {
    const opened: string[] = [];

    await gatherAsAsked({ ...OF, token: A_TOKEN }, opening().open, (token, instanceUrl) => {
      opened.push(`${token} at ${instanceUrl}`);
      return gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    });

    expect(opened).toEqual([`${A_TOKEN} at ${WORLD.instanceUrl}`]);
  });

  it('refuses a gather with no token, and opens no store to refuse it in', async () => {
    const { counted, open } = opening();

    await expect(gatherAsAsked({ ...OF, token: undefined }, open, () => refusing())).rejects.toThrow(
      'No token to read the instance with: set GITLAB_TOKEN or pass --token.',
    );
    expect(counted.opened).toBe(0);
  });

  it('answers a run that stopped short with the run, whose one line is already written, and closes the store', async () => {
    const { store, kept } = watching();
    const { counted, open } = opening(store);
    const { run, cost } = await gatherAsAsked({ ...OF, token: A_TOKEN }, open, () => refusing());

    expect(run).toEqual(kept.at(-1));
    expect(run.failure).toBeDefined();
    expect(cost).toBeUndefined();
    expect(written.map(({ message }) => message)).toEqual(['Gather ended']);
    expect(counted.closed).toBe(1);
  });
});

describe('a server run and a browser run of one subject', () => {
  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('collect the same report, set for set and record for record', async () => {
    const { store } = await ran();
    const collected = reportIn(await inABrowser());

    expect(collected).toBeDefined();
    expect((await store.find(WORLD.username, YEAR))?.report).toEqual(JSON.parse(JSON.stringify(collected)));
  });
});
