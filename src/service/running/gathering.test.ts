import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { around, type GitLabTransport, TimedOut } from '~/cli/client';
import { publishedCorpus } from '~/cli/published_data_double';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { ApiRequestError, LimitTooLong } from '~/cli/run/request_failure';
import { everyRequest } from '~/cli/testing/failing';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { meters } from '../metrics/meters';
import type { PublicReport } from '../serving/publicReport';
import type { GatherRun } from '../serving/store';
import { scraped } from '../testing/scraped';
import { writtenLines } from '../testing/stdout';
import { gatherOnServer, RUNS_AT_MOST_MS, type RunHandle, type RunOf, reasonFor, savedSet } from './gathering';

const OF: RunOf = { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year };

const YEAR = String(WORLD.year);

const AT = Date.parse('2027-01-02T03:04:05.000Z');

const STEP_MS = 100;

const stepping = (): (() => number) => {
  let read = 0;

  return () => AT + ++read * STEP_MS;
};

const REFUSED = new ApiRequestError('The instance would not answer this run', { status: 403 });

const refusing = (): GitLabTransport => everyRequest(() => Promise.reject(REFUSED));

interface Stored {
  readonly run: GatherRun;
  readonly report: PublicReport;
  readonly gatheredAt: string;
}

const aHandle = (held = new Map<string, unknown>(), over: Partial<RunHandle> = {}) => {
  const kept: GatherRun[] = [];
  const finished = new Map<string, unknown>();
  const stored: Stored[] = [];
  const keep = async (run: GatherRun) => void kept.push(run);
  const handle: RunHandle = {
    heldSets: async () => held,
    started: keep,
    setArrived: keep,
    setFinished: async ({ set, records }) => void finished.set(set, records),
    stored: async (run, report, gatheredAt) => void stored.push({ run, report, gatheredAt }),
    ended: keep,
    ...over,
  };

  return { handle, kept, finished, stored };
};

const ran = async (
  through: GitLabTransport = gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
  handling = aHandle(),
  counted = meters(),
) => {
  const { run, cost } = await gatherOnServer(OF, through, handling.handle, stepping(), counted);

  return { run, cost, ...handling };
};

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

describe('a gather run on the server', () => {
  it('stores the report it collected, of the account the instance answered for, the year it was told and when it ended', async () => {
    const { stored, run } = await ran();

    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ run: { year: YEAR }, report: { user_info: { id: THE_SUBJECT_ID } }, gatheredAt: run.endedAt }); // biome-ignore format: one stored a line
    expect(Object.keys(stored[0].report).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('keeps the run as each record set arrives, so what is watching it sees it fill', async () => {
    const { kept, run } = await ran();
    const arriving = PUBLISHED_FILES.map((_file, set) => set + 1);

    expect(kept.map(({ sets }) => sets)).toEqual([0, ...arriving, PUBLISHED_FILES.length]);
    expect(kept.every(({ id }) => id === run.id)).toBe(true);
    expect(kept.filter(({ endedAt }) => endedAt !== undefined)).toHaveLength(1);
  });

  it('is recorded as over once its report is stored, and not before', async () => {
    const { run, cost, kept } = await ran();

    expect([run.startedAt, run.endedAt]).toEqual([
      new Date(AT + STEP_MS).toISOString(),
      new Date(AT + 2 * STEP_MS).toISOString(),
    ]);
    expect(run.failure).toBeUndefined();
    expect(kept.at(-1)).toEqual(run);
    expect(cost?.totalRequests).toBeGreaterThan(0);
  });

  it('records a run that stopped as stopped, with the class of reason it stopped for, and stores no report', async () => {
    const { run, cost, kept, stored } = await ran(refusing());

    expect(run.failure).toBe('refused');
    expect(run.endedAt).toBeDefined();
    expect(cost).toBeUndefined();
    expect(kept.at(-1)).toEqual(run);
    expect(stored).toEqual([]);
  });

  it('records a run whose last record set arrives at its deadline as one that ran too long, once, storing nothing', async () => {
    const { promise: answered, resolve: answer } = Promise.withResolvers<void>();
    const handling = aHandle();
    const lastSetHeld = async (run: GatherRun) => {
      if (run.sets === PUBLISHED_FILES.length) await answered;
      await handling.handle.setArrived(run);
    };

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const running = ran(undefined, { ...handling, handle: { ...handling.handle, setArrived: lastSetHeld } });

      await vi.advanceTimersByTimeAsync(RUNS_AT_MOST_MS);
      const { run, stored } = await running;

      answer();
      await vi.advanceTimersByTimeAsync(0);

      expect(run).toMatchObject({ failure: 'ran too long', sets: PUBLISHED_FILES.length });
      expect(stored).toEqual([]);
      expect(written.filter(({ message }) => message === 'Gather ended')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('resumes from the record sets it holds, asking the instance nothing for them, and stores the whole report', async () => {
    const first = await ran();
    const again = await ran(refusing(), aHandle(first.finished));

    expect(again.run.failure).toBeUndefined();
    expect(again.stored[0].report).toEqual(first.stored[0].report);
  });
});

describe('a record set saved', () => {
  it('is refused carrying private work, naming where', () => {
    expect(() => savedSet({ username: 'alice', year: '2026' }, 'issues', publishedCorpus.issues, 1)).toThrow(
      'a record set carries private work, in issues.privateIssues',
    );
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
        sets: PUBLISHED_FILES.length,
        requests: cost?.totalRequests,
        elapsed_s: STEP_MS / 1000,
      },
    ]);
  });

  it('is one line for a run that stopped, naming the processor it stopped in, how far it got and why', async () => {
    const { run } = await ran(refusing());

    expect(ended()).toEqual([
      expect.objectContaining({
        severity: 'ERROR',
        run_id: run.id,
        outcome: 'stopped',
        failed_in: 'probed_capabilities',
        reason: 'refused',
        sets: 0,
        requests: expect.any(Number),
        error_type: 'Error',
        error_message: [
          'Failed to process probed_capabilities',
          '  caused by: Failed to fetch GQL (ProbeIssueWeight + ProbeIssueEpic + ProbeIssueBlocking + ProbeGroupEpic + ProbeAchievementCounts) after 1 attempts',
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

    await ran(everyRequest(() => Promise.reject(naming)));

    expect(ended()[0]).toMatchObject({ outcome: 'stopped' });
    expect(ended()[0].error_message).toContain(`caused by: GET ${WORLD.instanceUrl} failed`);
    expect(JSON.stringify(ended())).not.toContain(WORLD.username);
  });

  it('says a run that gathered every set stopped saving the report, and what the store said', async () => {
    const refused = new Error('null value in column "token_owner" of relation "reports" violates not-null constraint');
    await ran(undefined, aHandle(undefined, { stored: () => Promise.reject(refused) }));

    expect(ended()).toEqual([
      expect.objectContaining({
        outcome: 'stopped',
        sets: PUBLISHED_FILES.length,
        reason: 'store',
        error_type: 'Error',
        error_message: refused.message,
      }),
    ]);
    expect(ended()[0]).not.toHaveProperty('failed_in');
  });

  it('is one line, counted, for a run whose saved sets do not parse, the row saying why without blaming the store', async () => {
    const counted = meters();
    const unparsed = new SyntaxError('Unexpected end of JSON input');
    const { run, kept } = await ran(undefined, aHandle(undefined, { heldSets: () => Promise.reject(unparsed) }), counted); // biome-ignore format: one run a line

    expect(run.failure).toBe('other');
    expect(kept).toEqual([run]);
    expect(ended()).toEqual([expect.objectContaining({ outcome: 'stopped', error_type: 'SyntaxError' })]);
    expect(await scraped(counted, 'rebased_gathers_total{outcome="stopped",reason="other"}')).toBe(1);
  });

  it('names nobody whose work it read for a run that stopped at a project it had read, the run’s row saying why', async () => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const naming = (asked: string) => WORLD.projects.some(({ fullPath }) => asked.includes(fullPath) || asked.includes(encodeURIComponent(fullPath))); // biome-ignore format: one check a line
    const failing = new ApiRequestError('400 Bad Request — 400 Bad request', { status: 400 });
    const { run } = await ran(
      around(double, (send, signal, request) =>
        naming(JSON.stringify(request)) ? Promise.reject(failing) : send(signal),
      ),
    );

    expect(ended()[0]).toMatchObject({ outcome: 'stopped', error_message: expect.stringContaining(failing.message) });
    expect(run.failure).toBe('refused');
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
    const { cost } = await ran(through, aHandle(), counted);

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

    return around(double, (send, signal) => once(() => send(signal)));
  };

  it('counts a run whose report it stored as stored, and each processor’s requests as the census charged them', async () => {
    const { cost, read } = await counting();
    const issues = cost?.requests.find(({ processor }) => processor === 'issues')?.requests;

    expect(await read('rebased_gathers_started_total')).toBe(1);
    expect(await read('rebased_gathers_total{outcome="stored"}')).toBe(1);
    expect(await read('rebased_gather_duration_seconds_count')).toBe(1);
    expect(issues).toBeGreaterThan(0);
    expect(await read('rebased_gather_requests_total{processor="issues"}')).toBe(issues);
  });

  it('counts each request as it is sent, a run still waiting on its first answer having its requests scraped', async () => {
    const counted = meters();
    const { promise: answering, resolve: answer } = Promise.withResolvers<void>();
    const running = ran(around(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), (send, signal) => answering.then(() => send(signal))), aHandle(), counted); // biome-ignore format: one double a line

    await vi.waitFor(async () => expect(await scraped(counted, 'rebased_gather_requests_total{processor="probed_capabilities"}')).toBeGreaterThan(0)); // biome-ignore format: one wait a line
    answer();
    await running;
  });

  it('counts a run that stopped as stopped, why, and the processor it failed in, and no duration', async () => {
    const { read } = await counting(refusing());

    expect(await read('rebased_gathers_total{outcome="stopped",reason="refused"}')).toBe(1);
    expect(await read('rebased_gather_duration_seconds_count')).toBe(0);
    expect(await read('rebased_gather_processor_failures_total{processor="probed_capabilities"}')).toBe(1);
  });

  it('counts a request sent again after the instance failed it as a retry of the processor that sent it', async () => {
    const { read } = await counting(failingOnce());

    expect(await read('rebased_gather_retries_total{processor="probed_capabilities"}')).toBe(1);
    expect(await read('rebased_gathers_total{outcome="stored"}')).toBe(1);
  });

  it('counts the seconds each processor it ran took, each request it sent taking as long as the instance did', async () => {
    const LATENCY_MS = 5;
    let at = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => at);
    const { cost, read } = await counting(
      around(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), (send, signal) => {
        at += LATENCY_MS;
        return send(signal);
      }),
    );

    expect(cost?.requests.length).toBeGreaterThan(0);
    for (const { processor, requests } of cost?.requests ?? []) {
      expect(await read(`rebased_gather_processor_seconds_total{processor="${processor}"}`)).toBe((requests * LATENCY_MS) / 1000); // biome-ignore format: one check a line
    }
  });

  it('counts no retry where the instance refused what it will always refuse, the client asking once', async () => {
    const counted = meters();

    await ran(undefined, aHandle(), counted);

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

describe('why a gather stopped', () => {
  const wrapped = (cause: unknown): Error =>
    new Error('Failed to process issues', { cause: new Error('Failed to fetch GQL after 5 attempts', { cause }) });

  it.each([
    ['a rate limit asking for too long a wait', new LimitTooLong(7_200_000, 3_600_000), 'rate limit'],
    ['a 429', wrapped(new ApiRequestError('429', { status: 429 })), 'rate limit'],
    ['GitLab timing out, whatever status it timed out with', new TimedOut('GitLab timed out', { cause: new ApiRequestError('503', { status: 503 }) }), 'timed out'], // biome-ignore format: one case a line
    ['a request nothing answered in time', wrapped(new DOMException('The operation timed out', 'TimeoutError')), 'timed out'], // biome-ignore format: one case a line
    ['a 5xx', wrapped(new ApiRequestError('502 Bad Gateway', { status: 502 })), 'instance failed'],
    ['a 4xx', wrapped(new ApiRequestError('404 Not Found', { status: 404 })), 'refused'],
    ['an instance nothing reached', wrapped(new TypeError('fetch failed')), 'unreachable'],
    ['anything else', new SyntaxError('Unexpected end of JSON input'), 'other'],
  ])('is %s, read through its wrappings', (_case, cause, expected) => {
    expect(reasonFor(cause)).toBe(expected);
  });
});
