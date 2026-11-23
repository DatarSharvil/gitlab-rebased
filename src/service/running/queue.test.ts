import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { around, type GitLabTransport } from '~/cli/client';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { aPause } from '~/cli/rate_limit';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { mostInAMinute } from '~/cli/testing/most_in_a_minute';
import { WORLD } from '~/cli/testing/world';
import { type Meters, meters } from '../metrics/meters';
import { seasonOf } from '../serving/holding';
import type { ServiceAccount } from '../serving/serviceAccount';
import { openStore, type Store } from '../serving/store';
import { aStore, EVERY_RUN } from '../testing/memoryStore';
import { scraped } from '../testing/scraped';
import { writtenLines } from '../testing/stdout';
import { onOneSchema } from '../testing/storeDouble';
import { aRunQueue, gatherAsAsked, type RunQueue, runsAtOnce } from './queue';

const OF = { username: WORLD.username, instanceUrl: WORLD.instanceUrl, year: WORLD.year };

const SESSIONS = ['one-session', 'another', 'a-third'];

const YEARS = SESSIONS.map((by, before) => ({ by, of: { ...OF, year: OF.year - before } }));

const held = () => {
  let open = (): void => undefined;
  const gate = new Promise<void>((opened) => {
    open = opened;
  });
  const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
  const transport = around(double, (send, signal) => gate.then(() => send(signal)));

  return { open, transport };
};

const MORE_THAN_TWENTY_PAUSES = 25;

const AN_HOUR_MS = 3_600_000;

const refused = () => Promise.reject(new ApiRequestError('Refused', { status: 403 }));

const REQUESTS = /^rebased_gather_requests_total\{processor="(\w+)"\} (\d+)$/gm;

const requestsBefore = async (counted: Meters, set: string): Promise<Map<string, string>> => {
  const by = new Map<string, string>();

  for (const [, processor, requests] of (await counted.exposition()).matchAll(REQUESTS)) {
    if (processor !== set) by.set(processor, requests);
  }
  return by;
};

const PACED = /^rebased_gather_paced_seconds_total\{processor="[^"]+"\} (\S+)$/gm;

const pacedSeconds = async (counted: Meters): Promise<number> =>
  [...(await counted.exposition()).matchAll(PACED)].reduce((sum, [, seconds]) => sum + Number(seconds), 0);

const A_DAY_MS = 86_400_000;

const A_MINUTE_MS = 60_000;

const askedAgainAfterStoppingInTheLastSet = async (laterMs: number) => {
  const store = aStore();
  const counted = meters();
  const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
  let failing = true;
  let at = Date.parse('2027-01-02T03:04:05.000Z');
  const gql: GitLabTransport['gql'] = (q, v, s) =>
    failing && q.includes('query AuthoredMergeRequests') ? refused() : double.gql(q, v, s);
  const queue = aRunQueue({ ...double, gql }, store, 1, () => at, counted);

  await queue.ask(OF, SESSIONS[0]);
  await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toEqual({ state: 'stopped' }));
  const finished = await requestsBefore(counted, 'authored_merge_requests');

  failing = false;
  at += laterMs;
  await queue.ask(OF, SESSIONS[0]);
  await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'stored' }));

  return { finished, again: await requestsBefore(counted, 'authored_merge_requests') };
};

const storedAt = async (store: Store, username: string, year: string): Promise<boolean> =>
  (await store.list()).some((address) => address.username === username && address.year === year);

const revealedIn = async (store: Store, username: string, year: string): Promise<unknown> => {
  await store.reveal({ subjectId: THE_SUBJECT_ID, year });
  return (await store.find(username, year))?.report;
};

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

describe('the run queue', () => {
  it('runs no more than it is told at once, keeps every run from when it is queued, and stores each', async () => {
    const { open, transport } = held();
    const store = aStore();
    const queue = aRunQueue(transport, store, runsAtOnce({ REBASED_SERVER_RUNS_AT_ONCE: '2' }));

    for (const { by, of } of YEARS) await queue.ask(of, by);

    expect(SESSIONS.map((by) => queue.stateOf(by))).toEqual([
      { state: 'running', sets: 0, of: PUBLISHED_FILES.length },
      { state: 'running', sets: 0, of: PUBLISHED_FILES.length },
      { state: 'queued', position: 1, of: PUBLISHED_FILES.length },
    ]);
    expect(await store.runs(EVERY_RUN)).toHaveLength(SESSIONS.length);
    open();
    for (const { by, of } of YEARS) {
      await vi.waitFor(() => expect(queue.stateOf(by)).toEqual({ state: 'stored', at: `/${of.username}/${of.year}`, of: PUBLISHED_FILES.length })); // biome-ignore format: one wait a line
    }
    expect(await revealedIn(store, OF.username, String(OF.year))).toMatchObject({
      run_capabilities: { privateWork: false },
    });
  });

  it('counts the runs queued and running, as a scrape reads them', async () => {
    const { open, transport } = held();
    const counted = meters();
    const queue = aRunQueue(transport, aStore(), 2, Date.now, counted);
    const now = async () => [await scraped(counted, 'rebased_server_runs{state="queued"}'), await scraped(counted, 'rebased_server_runs{state="running"}')]; // biome-ignore format: one scrape a line

    for (const { by, of } of YEARS) await queue.ask(of, by);
    expect(await now()).toEqual([1, 2]);
    open();
    await vi.waitFor(async () => expect(await now()).toEqual([0, 0]));
  });

  it.each([
    ['unset', undefined],
    ['not a positive integer', '2.5'],
  ])('runs 3 at once where REBASED_SERVER_RUNS_AT_ONCE is %s', (_case, set) => {
    expect(runsAtOnce({ REBASED_SERVER_RUNS_AT_ONCE: set })).toBe(3);
  });

  it('hands back the run of a subject and year already going, whichever session asks, rather than queueing another', async () => {
    const store = aStore();
    const queue = aRunQueue(held().transport, store, 1);

    await queue.ask(OF, SESSIONS[0]);

    expect(await queue.ask(OF, SESSIONS[1])).toEqual({ state: 'running', sets: 0, of: PUBLISHED_FILES.length });
    expect(await store.runs(EVERY_RUN)).toHaveLength(1);
  });

  it('starts a run only once it is written down, so a late first write never undoes how it ended', async () => {
    const store = aStore();
    const { open, transport } = held();
    let written = (): void => undefined;
    const writing = new Promise<void>((done) => {
      written = done;
    });
    let first = true;
    const slow: Store = {
      ...store,
      keep: async (run) => {
        if (first && run.year === String(YEARS[1].of.year)) {
          first = false;
          await writing;
        }
        await store.keep(run);
      },
    };
    const queue = aRunQueue(transport, slow, 1);

    await queue.ask(YEARS[0].of, YEARS[0].by);
    const asking = queue.ask(YEARS[1].of, YEARS[1].by);

    open();
    await vi.waitFor(async () => expect(await storedAt(store, OF.username, String(YEARS[0].of.year))).toBe(true));
    await new Promise((settled) => setTimeout(settled, 100));
    written();
    await asking;
    await vi.waitFor(async () => expect((await store.runs(EVERY_RUN)).map(({ endedAt }) => endedAt !== undefined)).toEqual([true, true])); // biome-ignore format: one wait a line
  });

  it('starts no run the store would not write down, and says so to whoever asked', async () => {
    const store: Store = { ...aStore(), keep: () => Promise.reject(new Error('The store did not answer')) };
    const queue = aRunQueue(held().transport, store, 1);

    await expect(queue.ask(OF, SESSIONS[0])).rejects.toThrow('did not answer');
    await new Promise((settled) => setTimeout(settled, 50));
    expect(queue.stateOf(SESSIONS[0])).toBeUndefined();
  });

  describe('on a 429', () => {
    const FROM = Date.parse('2027-01-02T03:04:05.000Z');

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: FROM });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const limitedOnce = (headers: Record<string, string>, times = 1) => {
      const double = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: { every: 5, times, headers: () => headers } }); // biome-ignore format: one double a line
      const sent: number[] = [];
      const transport = around(double, (send, signal) => {
        sent.push(Date.now());
        return send(signal);
      });

      return { sent, transport };
    };

    it('pauses every run for the hour a Retry-After asks, saying until when, then stores every one', async () => {
      const { sent, transport } = limitedOnce({ 'retry-after': '3600' });
      const queue = aRunQueue(transport, aStore(), 2);

      for (const { by, of } of YEARS.slice(0, 2)) await queue.ask(of, by);
      await vi.advanceTimersByTimeAsync(AN_HOUR_MS - 1);
      const before = sent.length;

      for (const { by } of YEARS.slice(0, 2)) {
        expect(queue.stateOf(by)).toMatchObject({
          state: 'waiting',
          until: '2027-01-02T04:04:05.000Z',
          of: PUBLISHED_FILES.length,
        });
      }
      expect(sent.every((at) => at === FROM)).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      for (const { by } of YEARS.slice(0, 2)) {
        await vi.waitFor(() => expect(queue.stateOf(by)).toMatchObject({ state: 'stored' }));
      }
      expect(sent.length).toBeGreaterThan(before);
    });

    it.each([
      ['RateLimit-ResetTime, where it carries that', { 'ratelimit-resettime': 'Sat, 02 Jan 2027 03:06:30 GMT' }, '2027-01-02T03:06:30.000Z'], // biome-ignore format: one case a line
      ['the next minute, where it carries no header', {}, '2027-01-02T03:05:00.000Z'],
    ])('pauses until %s, and counts it', async (_case, headers, until) => {
      const counted = meters();
      const queue = aRunQueue(limitedOnce(headers).transport, aStore(), 1, Date.now, counted);

      await queue.ask(OF, SESSIONS[0]);
      await vi.advanceTimersByTimeAsync(0);

      expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'waiting', until });
      expect(await scraped(counted, 'rebased_gather_rate_limited_total')).toBe(1);
      await vi.advanceTimersByTimeAsync(Date.parse(until) - FROM);
      await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'stored' }));
    });

    it('waits a 429 out once, sending the request again once and counting it as one request', async () => {
      const ranThrough = async (limits: number) => {
        const { sent, transport } = limitedOnce({}, limits);
        const counted = meters();
        const queue = aRunQueue(transport, aStore(), 1, Date.now, counted);

        await queue.ask(OF, SESSIONS[0]);
        await vi.advanceTimersByTimeAsync(A_MINUTE_MS);
        await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'stored' }));
        return { sent: sent.length, limited: await scraped(counted, 'rebased_gather_rate_limited_total') };
      };
      const unlimited = await ranThrough(0);
      const limited = await ranThrough(1);
      const requests = written.filter(({ message }) => message === 'Gather ended').map((line) => line.requests);

      expect(limited).toEqual({ sent: unlimited.sent + 1, limited: 1 });
      expect(requests).toEqual([unlimited.sent, unlimited.sent]);
    });

    it('ends a run dropped while it waits at once, starting the next in its place', async () => {
      const queue = aRunQueue(limitedOnce({ 'retry-after': '3600' }).transport, aStore(), 1);

      for (const { by, of } of YEARS.slice(0, 2)) await queue.ask(of, by);
      await vi.advanceTimersByTimeAsync(0);
      expect(queue.stateOf(YEARS[0].by)).toMatchObject({ state: 'waiting' });
      await queue.drop(YEARS[0].of);
      await vi.advanceTimersByTimeAsync(0);

      expect(written).toContainEqual(expect.objectContaining({ message: 'Gather ended', outcome: 'dropped' }));
      expect(queue.stateOf(YEARS[1].by)).toMatchObject({ state: 'waiting', until: '2027-01-02T04:04:05.000Z' });
    });

    it('paces two runs at once under the one ceiling of the account they share, counting the seconds paced', async () => {
      const { sent, transport } = limitedOnce({}, 0);
      const counted = meters();
      const queue = aRunQueue(transport, aStore(), 2, Date.now, counted, aPause({ perMinute: 10 }));

      for (const { by, of } of YEARS.slice(0, 2)) await queue.ask(of, by);
      await vi.advanceTimersByTimeAsync(20 * A_MINUTE_MS);
      for (const { by } of YEARS.slice(0, 2)) {
        await vi.waitFor(() => expect(queue.stateOf(by)).toMatchObject({ state: 'stored' }));
      }

      expect(mostInAMinute(sent)).toBe(10);
      expect(await pacedSeconds(counted)).toBeGreaterThan(A_MINUTE_MS / 1000);
    });

    it('stops a run GitLab asks to wait longer than an hour, saying why', async () => {
      const store = aStore();
      const queue = aRunQueue(limitedOnce({ 'retry-after': '3601' }).transport, store, 1);

      await queue.ask(OF, SESSIONS[0]);

      await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toEqual({ state: 'stopped' }));
      expect(await store.runs(EVERY_RUN)).toEqual([expect.objectContaining({ failure: 'rate limit' })]);
    });
  });

  it('waits out a 429 however often the instance answers one, being stopped for none and counting each', async () => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const counted = meters();
    let limited = MORE_THAN_TWENTY_PAUSES;
    const limiting = <T>(query: string, send: () => Promise<T>): Promise<T> =>
      query.includes('UserProfile') && limited-- > 0
        ? Promise.reject(new ApiRequestError('429 Too Many Requests', { status: 429, retryAfterMs: 1 }))
        : send();
    const queue = aRunQueue({ ...double, gql: (q, v, s) => limiting(q, () => double.gql(q, v, s)) }, aStore(), 1, Date.now, counted); // biome-ignore format: one double a line

    await queue.ask(OF, SESSIONS[0]);

    await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'stored' }));
    expect(await scraped(counted, 'rebased_gather_rate_limited_total')).toBe(MORE_THAN_TWENTY_PAUSES);
  });

  it('records every unfinished run as stopped at shutdown, saying why, and queues each again on the next start', async () => {
    const store = aStore();
    const before = aRunQueue(held().transport, store, 1);

    for (const { by, of } of YEARS.slice(0, 2)) await before.ask(of, by);
    await before.stop();

    expect(await store.runs(EVERY_RUN)).toEqual([
      expect.objectContaining({ endedAt: expect.any(String), failure: 'shut down' }),
      expect.objectContaining({ endedAt: expect.any(String), failure: 'shut down' }),
    ]);
    await aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 2).resume();
    for (const { of } of YEARS.slice(0, 2)) {
      await vi.waitFor(async () => expect(await storedAt(store, of.username, String(of.year))).toBe(true));
    }
  });

  it('counts the subject who asked for a run as publishing once it is stored, after a restart too, and nobody for an operator’s', async () => {
    const store = aStore();
    const at = () => Date.parse('2027-01-02T03:04:05.000Z');
    const before = aRunQueue(held().transport, store, 2, at);

    await before.ask(YEARS[0].of, YEARS[0].by, 'gid://gitlab/User/1');
    await before.ask(YEARS[1].of);
    await before.stop();
    await aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 2, at).resume();
    for (const { of } of YEARS.slice(0, 2)) {
      await vi.waitFor(async () => expect(await storedAt(store, of.username, String(of.year))).toBe(true));
    }

    expect(await store.season(2026)).toMatchObject({ published: 1 });
  });

  it('queues again a run whose instance went quiet, once it has been quiet three minutes and not before', async () => {
    const store = aStore();
    let at = Date.parse('2027-01-02T03:04:05.000Z');
    const crashed = aRunQueue(held().transport, store, 1, () => at);
    const after = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1, () => at);

    await crashed.ask(OF, SESSIONS[0]);
    at += 2 * A_MINUTE_MS;
    await after.resume();
    expect(await store.runs(EVERY_RUN)).toHaveLength(1);

    at += A_MINUTE_MS + 1;
    await after.resume();
    await vi.waitFor(async () => expect(await storedAt(store, OF.username, String(OF.year))).toBe(true));
    expect((await store.runs(EVERY_RUN)).at(-1)).toMatchObject({ failure: 'stopped answering' });
  });

  it('counts a run claimed from an instance that went quiet as stopped, once, on the instance that claims it', async () => {
    const store = aStore();
    const counted = meters();
    let at = Date.parse('2027-01-02T03:04:05.000Z');
    const crashed = aRunQueue(held().transport, store, 2, () => at, meters());
    const after = aRunQueue(held().transport, store, 2, () => at, counted);

    for (const { by, of } of YEARS.slice(0, 2)) await crashed.ask(of, by);
    at += 3 * A_MINUTE_MS + 1;
    await after.resume();
    at += A_MINUTE_MS;
    await after.resume();

    expect(await scraped(counted, 'rebased_gathers_total{where="server",outcome="stopped",reason="stopped answering"}')).toBe(2); // biome-ignore format: one scrape a line
  });

  it('counts a run stopped at shutdown as stopped once, the instance that queues it again counting nothing more', async () => {
    const store = aStore();
    const [stopping, resuming] = [meters(), meters()];
    const before = aRunQueue(held().transport, store, 1, Date.now, stopping);

    for (const { by, of } of YEARS.slice(0, 2)) await before.ask(of, by);
    await before.stop();
    await aRunQueue(held().transport, store, 2, Date.now, resuming).resume();

    expect(await store.runs(EVERY_RUN)).toHaveLength(4);
    expect(await scraped(stopping, 'rebased_gathers_total{where="server",outcome="stopped",reason="shut down"}')).toBe(2); // biome-ignore format: one scrape a line
    expect(await scraped(resuming, 'rebased_gathers_total{where="server",outcome="stopped",reason="shut down"}')).toBe(0); // biome-ignore format: one scrape a line
  });

  it('stores no report once shutdown began, the run queued again storing it from the sets it finished and letting them go', async () => {
    const store = aStore();
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const { open, transport } = held();
    const before = aRunQueue({ ...double, gql: (q, v, s) => (q.includes('query AuthoredMergeRequests') ? transport.gql(q, v, s) : double.gql(q, v, s)) }, store, 1); // biome-ignore format: one double a line
    const counted = meters();

    await before.ask(OF, SESSIONS[0]);
    await vi.waitFor(() => expect(before.stateOf(SESSIONS[0])).toMatchObject({ sets: PUBLISHED_FILES.length - 2 }));
    await before.stop();
    open();
    await vi.waitFor(async () => expect(await store.setsOf(OF.username, String(OF.year), Date.now())).toHaveProperty('size', PUBLISHED_FILES.length + 2)); // biome-ignore format: one wait a line
    expect(await storedAt(store, OF.username, String(OF.year))).toBe(false);

    await aRunQueue(double, store, 1, Date.now, counted).resume();
    await vi.waitFor(async () => expect(await storedAt(store, OF.username, String(OF.year))).toBe(true));
    expect(await counted.exposition()).not.toMatch(/^rebased_gather_requests_total\{.*\} [1-9]/m);
    expect(await store.setsOf(OF.username, String(OF.year), Date.now())).toEqual(new Map());
  });

  it('gathers every set again where those a stopped run saved are a day old', async () => {
    const { finished, again } = await askedAgainAfterStoppingInTheLastSet(A_DAY_MS);

    expect([...again.values()]).toEqual([...finished.values()].map((requests) => String(2 * Number(requests))));
  });

  it('drops a queued run before it starts, telling whoever asked that it stopped, so nothing asks for it again', async () => {
    const { open, transport } = held();
    const store = aStore();
    const queue = aRunQueue(transport, store, 1);

    for (const { by, of } of YEARS.slice(0, 2)) await queue.ask(of, by);
    await queue.drop(YEARS[1].of);
    await store.takeDown({ subjectId: 'gid://gitlab/User/1', username: OF.username, year: String(YEARS[1].of.year) });
    open();

    await vi.waitFor(() => expect(queue.stateOf(YEARS[0].by)).toMatchObject({ state: 'stored' }));
    expect(queue.stateOf(YEARS[1].by)).toEqual({ state: 'stopped' });
    expect((await store.runs(EVERY_RUN)).map(({ year }) => year)).toEqual([String(YEARS[0].of.year)]);
  });

  it('counts a run dropped before it started as dropped, once, as a scrape reads it', async () => {
    const counted = meters();
    const queue = aRunQueue(held().transport, aStore(), 1, Date.now, counted);

    for (const { by, of } of YEARS.slice(0, 2)) await queue.ask(of, by);
    await queue.drop(YEARS[1].of);
    await queue.drop(YEARS[1].of);

    expect(await scraped(counted, 'rebased_gathers_total{where="server",outcome="dropped"}')).toBe(1);
  });

  it('ends a dropped run at its next request, retrying nothing and counting no processor as failed', async () => {
    const { open, transport } = held();
    const counted = meters();
    const queue = aRunQueue(transport, aStore(), 1, Date.now, counted);

    await queue.ask(OF, SESSIONS[0]);
    await queue.drop(OF);
    open();

    await vi.waitFor(
      () => expect(written).toContainEqual(expect.objectContaining({ message: 'Gather ended', outcome: 'dropped' })),
      { timeout: 500 },
    );
    expect(await counted.exposition()).not.toMatch(/^rebased_gather_(retries|processor_failures)_total\{.*\} [1-9]/m);
  });

  it('drops a running run, which asks the instance nothing more and writes nothing more', async () => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const { open, transport } = held();
    let asked = 0;
    const counting: GitLabTransport = {
      ...double,
      gql: (q, v, s) => {
        asked += 1;
        return q.includes('query AuthoredMergeRequests') ? transport.gql(q, v, s) : double.gql(q, v, s);
      },
    };
    const store = aStore();
    const queue = aRunQueue(counting, store, 1);

    await queue.ask(OF, SESSIONS[0]);
    await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ sets: PUBLISHED_FILES.length - 2 }));
    await queue.drop(OF);
    await store.takeDown({ subjectId: 'gid://gitlab/User/1', username: OF.username, year: String(OF.year) });
    const before = asked;
    open();
    await new Promise((settled) => setTimeout(settled, 100));

    expect(asked).toBe(before);
    expect(await store.runs(EVERY_RUN)).toEqual([]);
    expect(await storedAt(store, OF.username, String(OF.year))).toBe(false);
    expect((await store.setsOf(OF.username, String(OF.year), Date.now())).size).toBe(0);
    await vi.waitFor(() =>
      expect(written).toContainEqual(
        expect.objectContaining({ message: 'Gather ended', outcome: 'dropped', severity: 'INFO' }),
      ),
    );
  });

  it('queues a year asked for while it is being taken down only once the store has let it go', async () => {
    const store = aStore();
    const queue = aRunQueue(held().transport, store, 2);
    let removed = (): void => undefined;
    const removing = new Promise<void>((done) => {
      removed = done;
    });
    const address = { subjectId: 'gid://gitlab/User/1', username: OF.username, year: String(OF.year) };

    await queue.ask(OF, SESSIONS[0]);
    const dropping = queue.drop(OF, async () => {
      await removing;
      await store.takeDown(address);
    });
    const asking = queue.ask(OF, SESSIONS[1]);

    await new Promise((settled) => setTimeout(settled, 50));
    removed();
    await dropping;

    expect(await asking).toMatchObject({ state: 'running' });
    expect(await store.runs(EVERY_RUN)).toHaveLength(1);
  });

  it('drops a run only once the writes it had begun are done, so none lands after the year is taken down', async () => {
    const store = aStore();
    const { open, transport } = held();
    let written = (): void => undefined;
    const writing = new Promise<void>((done) => {
      written = done;
    });
    const slow: Store = {
      ...store,
      keep: async (run) => {
        await writing;
        await store.keep(run);
      },
    };
    const queue = aRunQueue(transport, slow, 1);
    const asking = queue.ask(OF, SESSIONS[0]);
    let dropped = false;

    const dropping = queue.drop(OF).then(() => {
      dropped = true;
    });
    await new Promise((settled) => setTimeout(settled, 50));
    expect(dropped).toBe(false);
    written();
    open();
    await dropping;
    await asking.catch(() => undefined);
    await store.takeDown({ subjectId: 'gid://gitlab/User/1', username: OF.username, year: String(OF.year) });
    await new Promise((settled) => setTimeout(settled, 50));

    expect(await store.runs(EVERY_RUN)).toEqual([]);
  });

  it('queues a year again straight after it was dropped, the cooldown going with it', async () => {
    const store = aStore();
    const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);

    await queue.ask(OF, SESSIONS[0]);
    await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'stored' }));
    await queue.drop(OF);

    expect(await queue.ask(OF, SESSIONS[0])).not.toMatchObject({ state: 'cooling' });
  });

  it('wipes the store and drops every run queued and running, none of which writes to it again, and runs what is asked after', async () => {
    const { open, transport } = held();
    const store = aStore();
    const counted = meters();
    const queue = aRunQueue(transport, store, 1, Date.now, counted);
    const now = async () => [await scraped(counted, 'rebased_server_runs{state="queued"}'), await scraped(counted, 'rebased_server_runs{state="running"}')]; // biome-ignore format: one scrape a line

    for (const { by, of } of YEARS.slice(0, 2)) await queue.ask(of, by);
    expect(await queue.wipe()).toEqual({ wiped: { reports: 0, gathers: 2, runSets: 0, sessions: 0 }, dropped: 2 });
    open();
    await vi.waitFor(async () => expect(await now()).toEqual([0, 0]));

    expect(await store.runs(EVERY_RUN)).toEqual([]);
    expect(await store.list()).toEqual([]);
    expect(await store.setsOf(OF.username, String(OF.year), Date.now())).toEqual(new Map());
    expect(YEARS.slice(0, 2).map(({ by }) => queue.stateOf(by))).toEqual([undefined, undefined]);

    await queue.ask(OF, SESSIONS[0]);
    await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'stored' }));
  });

  it('wipes only once a write already under way has landed, so the wipe takes that too', async () => {
    const store = aStore();
    let landed = (): void => undefined;
    const landing = new Promise<void>((done) => {
      landed = done;
    });
    let saving = false;
    const slow: Store = {
      ...store,
      writeReport: async (stored, pages) => {
        saving = true;
        await landing;
        await store.writeReport(stored, pages);
      },
    };
    const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), slow, 1);

    await queue.ask(OF, SESSIONS[0]);
    await vi.waitFor(() => expect(saving).toBe(true));
    const wiping = queue.wipe();

    await new Promise((settled) => setTimeout(settled, 50));
    landed();
    expect(await wiping).toMatchObject({ wiped: { reports: 1 } });
    await new Promise((settled) => setTimeout(settled, 50));
    expect(await store.list()).toEqual([]);
    expect(await store.runs(EVERY_RUN)).toEqual([]);
  });

  it('queues a run asked for while the store is being wiped only once the wipe is done, so the wipe leaves it', async () => {
    const store = aStore();
    let done = (): void => undefined;
    const finishing = new Promise<void>((finished) => {
      done = finished;
    });
    const slow: Store = {
      ...store,
      wipe: async () => {
        await finishing;
        return store.wipe();
      },
    };
    const queue = aRunQueue(held().transport, slow, 1);
    let asked = false;

    const wiping = queue.wipe();
    const asking = queue.ask(OF, SESSIONS[0]).then(() => {
      asked = true;
    });

    await new Promise((settled) => setTimeout(settled, 50));
    expect(asked).toBe(false);
    done();
    await wiping;
    await asking;
    expect(await store.runs(EVERY_RUN)).toHaveLength(1);
    expect(queue.stateOf(SESSIONS[0])).toMatchObject({ state: 'running' });
  });

  describe('a run its subject did not ask for', () => {
    const stored = async (queue: RunQueue, store: Store): Promise<void> => {
      await queue.ask(OF);
      await vi.waitFor(async () => expect(await storedAt(store, OF.username, String(OF.year))).toBe(true));
    };

    it('stores its report where no answer reaches it, where the subject’s own run is stored for all to see', async () => {
      const store = aStore();
      const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);
      const lastYear = { ...OF, year: OF.year - 1 };

      await stored(queue, store);
      expect(await store.find(OF.username, String(OF.year))).toBeUndefined();
      await queue.ask(lastYear, SESSIONS[0], THE_SUBJECT_ID);
      await vi.waitFor(async () => expect(await store.find(OF.username, String(lastYear.year))).toBeDefined());
    });

    it('is revealed to its subject the moment they ask for its year, cooling or not, gathering nothing again', async () => {
      const store = aStore();
      const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);
      await stored(queue, store);

      expect(await queue.ask(OF, SESSIONS[0], THE_SUBJECT_ID)).toEqual({
        state: 'stored',
        at: `/${OF.username}/${OF.year}`,
        of: PUBLISHED_FILES.length,
      });
      expect(await store.find(OF.username, String(OF.year))).toBeDefined();
      expect(await store.runs(EVERY_RUN)).toHaveLength(1);
      expect(await store.season(seasonOf(Date.now()))).toMatchObject({ published: 1 });
    });

    it('reveals nothing to a subject who asks for another account’s year', async () => {
      const store = aStore();
      const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);

      await stored(queue, store);

      expect(await queue.ask(OF, SESSIONS[0], 'gid://gitlab/User/999')).toEqual({ state: 'cooling', until: expect.any(Number) }); // biome-ignore format: one assertion a line
      expect(await store.find(OF.username, String(OF.year))).toBeUndefined();
    });

    it('becomes the run of the subject who asks while it is going, and is stored for all to see', async () => {
      const { open, transport } = held();
      const store = aStore();
      const queue = aRunQueue(transport, store, 1);

      await queue.ask(OF);
      expect(await queue.ask(OF, SESSIONS[0], THE_SUBJECT_ID)).toMatchObject({ state: 'running' });
      open();
      await vi.waitFor(async () => expect(await store.find(OF.username, String(OF.year))).toBeDefined());
      expect(await store.season(seasonOf(Date.now()))).toMatchObject({ published: 1 });
    });

    it('becomes the run of the subject who asks while its report is being written, and is stored for all to see', async () => {
      const store = aStore();
      const writing = Promise.withResolvers<void>();
      const written = Promise.withResolvers<void>();
      const slow: Store = {
        ...store,
        writeReport: async (stored, pages) => {
          writing.resolve();
          await written.promise;
          await store.writeReport(stored, pages);
        },
      };
      const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), slow, 1);

      await queue.ask(OF);
      await writing.promise;
      await queue.ask(OF, SESSIONS[0], THE_SUBJECT_ID);
      written.resolve();

      await vi.waitFor(async () => expect(await store.find(OF.username, String(OF.year))).toBeDefined());
      expect(await store.season(seasonOf(Date.now()))).toMatchObject({ published: 1 });
    });
  });

  describe('with a subject’s own runs and an operator’s queued', () => {
    const [OWN, ANOTHER_OWN, OPERATORS, ANOTHER_OPERATORS] = [2026, 2025, 2024, 2023].map((year) => ({ ...OF, year }));

    const storing = () => {
      const store = aStore();
      const order: string[] = [];
      const noting: Store = {
        ...store,
        writeReport: async (stored, pages) => {
          order.push(stored.year);
          await store.writeReport(stored, pages);
        },
      };

      return { store, noting, order };
    };

    it('gives a free slot to the subject’s run first, whichever was asked for first', async () => {
      const { open, transport } = held();
      const { noting, order } = storing();
      const queue = aRunQueue(transport, noting, 1);

      await queue.ask(OWN, SESSIONS[0], THE_SUBJECT_ID);
      await queue.ask(OPERATORS);
      await queue.ask(ANOTHER_OPERATORS);
      expect(await queue.ask(ANOTHER_OWN, SESSIONS[1], THE_SUBJECT_ID)).toMatchObject({ state: 'queued', position: 1 });
      open();

      await vi.waitFor(() => expect(order).toEqual(['2026', '2025', '2024', '2023']));
    });

    it('moves an operator’s queued run ahead of the operator’s others once its subject asks for it', async () => {
      const { open, transport } = held();
      const { noting, order } = storing();
      const queue = aRunQueue(transport, noting, 1);

      await queue.ask(OWN, SESSIONS[0], THE_SUBJECT_ID);
      await queue.ask(OPERATORS);
      await queue.ask(ANOTHER_OPERATORS);
      expect(await queue.ask(ANOTHER_OPERATORS, SESSIONS[1], THE_SUBJECT_ID)).toMatchObject({ state: 'queued', position: 1 }); // biome-ignore format: one assertion a line
      open();

      await vi.waitFor(() => expect(order).toEqual(['2026', '2023', '2024']));
    });

    it('calls off only the operator’s runs not yet started, recording each as called off, and lets the rest finish', async () => {
      const { open, transport } = held();
      const counted = meters();
      const { store, noting, order } = storing();
      const queue = aRunQueue(transport, noting, 1, Date.now, counted);

      await queue.ask(OPERATORS);
      await queue.ask(ANOTHER_OPERATORS);
      await queue.ask(ANOTHER_OWN);
      await queue.ask(OWN, SESSIONS[0], THE_SUBJECT_ID);

      expect(await queue.callOff([OPERATORS, ANOTHER_OPERATORS, ANOTHER_OWN, OWN])).toBe(2);
      expect(await queue.callOff([ANOTHER_OPERATORS])).toBe(0);
      open();

      await vi.waitFor(() => expect(order).toEqual(['2024', '2026']));
      expect(
        Object.fromEntries((await store.runs(EVERY_RUN)).map(({ year, endedAt, failure }) => [year, { ended: endedAt !== undefined, failure }])), // biome-ignore format: one map a line
      ).toEqual({
        2026: { ended: true, failure: undefined },
        2025: { ended: true, failure: 'called off' },
        2024: { ended: true, failure: undefined },
        2023: { ended: true, failure: 'called off' },
      });
      expect(await scraped(counted, 'rebased_gathers_total{where="server",outcome="dropped"}')).toBe(2);
      expect(await queue.ask(ANOTHER_OWN)).toMatchObject({ state: 'running' });
    });
  });

  it('queues a run asked for by no session, which no session is then answered about', async () => {
    const store = aStore();
    const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);

    expect(await queue.ask(OF)).toEqual({ state: 'running', sets: 0, of: PUBLISHED_FILES.length });
    await vi.waitFor(async () => expect(await storedAt(store, OF.username, String(OF.year))).toBe(true));
    expect(queue.stateOf('')).toBeUndefined();
  });
});

describe('a gather the command line asked for', () => {
  const YEAR = String(WORLD.year);
  const AS_ASKED = { username: WORLD.username, year: WORLD.year };
  const THE_SERVICE_ACCOUNT: ServiceAccount = {
    transport: gitlabDouble(NOTHING_FOREIGN_IS_READABLE),
    pause: aPause(),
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

  it('gathers the subject’s public work as the service account, stores the run unrevealed, and closes the store', async () => {
    const store = aStore();
    const { counted, open } = opening(store);
    const { run } = await gatherAsAsked(AS_ASKED, THE_SERVICE_ACCOUNT, open);

    expect(await store.runs(EVERY_RUN)).toEqual([run]);
    expect(await store.find(WORLD.username, YEAR)).toBeUndefined();
    expect(await revealedIn(store, WORLD.username, YEAR)).toMatchObject({
      run_capabilities: { privateWork: false },
    });
    expect(counted.closed).toBe(1);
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
      const transport = around(double, (send, signal) => reading(() => send(signal)));

      try {
        await gatherAsAsked(AS_ASKED, { ...THE_SERVICE_ACCOUNT, transport }, () => gathering);

        expect(Math.max(...seen)).toBeGreaterThan(0);
        expect(Math.max(...seen)).toBeLessThan(PUBLISHED_FILES.length);
        expect((await watching.runs(EVERY_RUN))[0]).toMatchObject({ sets: PUBLISHED_FILES.length });
      } finally {
        await watching.close();
      }
    });
  });

  it('records a run whose report it stored as stored, even where the store would not let go of its saved sets', async () => {
    const store = aStore();
    const holding: Store = { ...store, dropSets: () => Promise.reject(new Error('The store did not answer')) };
    const { run } = await gatherAsAsked(AS_ASKED, THE_SERVICE_ACCOUNT, () => holding);

    expect(run.failure).toBeUndefined();
    expect(await storedAt(store, WORLD.username, YEAR)).toBe(true);
  });

  it('waits out a 429 with no queue to pause it, and stores the year', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: Date.parse('2027-01-02T03:04:05.000Z') });
    const limited = { every: 5, times: 1, headers: () => ({ 'retry-after': '60' }) };
    const store = aStore();
    const transport = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: limited });

    try {
      const running = gatherAsAsked(AS_ASKED, { ...THE_SERVICE_ACCOUNT, transport }, opening(store).open);

      await vi.advanceTimersByTimeAsync(60_000);
      expect((await running).run.failure).toBeUndefined();
      expect(await storedAt(store, WORLD.username, YEAR)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails saying why where the service account is withheld, and opens no store', async () => {
    const { counted, open } = opening();

    await expect(gatherAsAsked(AS_ASKED, { withheld: 'member of a group' }, open)).rejects.toThrow('member of a group');
    expect(counted.opened).toBe(0);
  });

  it('refuses a year before 2025, and opens no store', async () => {
    const { counted, open } = opening();

    await expect(gatherAsAsked({ ...AS_ASKED, year: 2024 }, THE_SERVICE_ACCOUNT, open)).rejects.toThrow('2025');
    expect(counted.opened).toBe(0);
  });
});
