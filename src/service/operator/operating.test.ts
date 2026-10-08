import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { EVERY_SET } from '../gather/gathering';
import { aRunQueue, type RunQueue } from '../running/queue';
import type { GatherRun, StoredReport } from '../serving/store';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { GATHERED } from '../testing/storeDouble';
import {
  type Listing,
  OPERATOR_PATH,
  pageAt,
  type Queueing,
  queuedBy,
  type Recent,
  RUNS_PATH,
  recentBy,
  WIPE_PATH,
  type Wiping,
  wipedBy,
} from './operating';

const PASSWORD = 'a-gate-password-long-enough-to-hold';

const INSTANCE_URL = 'https://gitlab.example.com';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const ORIGIN = 'https://rebased.example.com';

const NEVER_ANSWERING: GitLabTransport = { gql: () => new Promise(() => undefined), rest: () => new Promise(() => undefined) }; // biome-ignore format: one double a line

const REPORT: StoredReport = {
  subjectId: 'gid://gitlab/User/1',
  username: 'alice',
  year: '2026',
  provenance: GATHERED,
  report: { user_info: { username: 'alice' } },
};

const operating = (gated = true) => {
  const password = gated ? PASSWORD : undefined;
  const store = aStore(REPORT);
  const queue = aRunQueue(NEVER_ANSWERING, store, 1, () => NOW);
  const wiping: Wiping = { password, holding: async () => ({ store, queue }) };
  const queueing = (over: Partial<Queueing> = {}): Queueing => ({
    password,
    running: async () => ({ queue, instanceUrl: INSTANCE_URL }),
    now: NOW,
    ...over,
  });

  const listing: Listing = { password, store: () => store };

  return { store, queue, wiping, queueing, listing };
};

const posting = (path: string, fields: Record<string, string>): Request => {
  const sent = new URLSearchParams(fields).toString();

  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(sent.length) },
    body: sent,
  });
};

const wiping = (password = PASSWORD): Request => posting(WIPE_PATH, { password });

const queueing = (usernames: string, years: string, password = PASSWORD): Request =>
  posting(RUNS_PATH, { password, usernames, years });

/** What the page the operator is sent back to shows of an answer. */
const shown = (answer: Response) => {
  expect(answer.status).toBe(303);
  const back = new URL(answer.headers.get('location') ?? '', ORIGIN);

  expect(back.origin).toBe(ORIGIN);
  return pageAt(back, PASSWORD);
};

const askingForRecent = (password = PASSWORD): Request => posting(OPERATOR_PATH, { password });

const aResponse = (answer: Response | Recent): Response => {
  if (!(answer instanceof Response)) throw new Error('Listed runs where it should have answered without');
  return answer;
};

const aList = (answer: Response | Recent): Recent => {
  if (answer instanceof Response) throw new Error(`Answered ${answer.status} where it should have listed runs`);
  return answer;
};

const asked = (queue: RunQueue, username: string, by?: string) =>
  queue.ask({ username, instanceUrl: INSTANCE_URL, year: 2026 }, by);

let lines: Record<string, unknown>[];

beforeEach(() => {
  lines = writtenLines();
});

describe('the operator page', () => {
  it('answers 404 where no gate is set', () => {
    expect(pageAt(new URL(`${ORIGIN}/operator`), undefined)).toMatchObject({ status: 404 });
  });

  it('shows nothing done, where nothing was', () => {
    expect(pageAt(new URL(`${ORIGIN}/operator`), PASSWORD)).toEqual({ outcome: undefined });
  });

  it.each([
    ['a refusal it never gives', '?refused=constructor'],
    ['a count that is not one', '?asked=6&queued=-1&cooling=0'],
  ])('shows nothing done for %s', (_case, search) => {
    expect(pageAt(new URL(`${ORIGIN}/operator${search}`), PASSWORD)).toEqual({ outcome: undefined });
  });

  it.each([
    ['to wipe the store', (deps: ReturnType<typeof operating>) => wipedBy(wiping(), deps.wiping)],
    ['to queue runs', (deps: ReturnType<typeof operating>) => queuedBy(queueing('bob', '2026'), deps.queueing())],
    [
      'for recent runs',
      (deps: ReturnType<typeof operating>) => recentBy(askingForRecent(), deps.listing).then(aResponse),
    ],
  ])('answers 404 when asked %s where no gate is set, and changes nothing', async (_case, asking) => {
    const deps = operating(false);

    expect((await asking(deps)).status).toBe(404);
    expect(await deps.store.list()).toHaveLength(1);
    expect(await deps.store.runs()).toEqual([]);
  });

  it('reaches neither the store nor the queue where no gate is set', async () => {
    const unreachable = () => Promise.reject(new Error('reached'));

    expect((await wipedBy(wiping(), { password: undefined, holding: unreachable })).status).toBe(404);
    expect((await queuedBy(queueing('bob', '2026'), { password: undefined, running: unreachable })).status).toBe(404);
    expect(
      await recentBy(askingForRecent(), {
        password: undefined,
        store: () => {
          throw new Error('reached');
        },
      }),
    ).toMatchObject({ status: 404 });
  });

  it.each([
    ['a wipe without the password', (deps: ReturnType<typeof operating>) => wipedBy(posting(WIPE_PATH, {}), deps.wiping)], // biome-ignore format: one case a line
    ['a wipe with the wrong one', (deps: ReturnType<typeof operating>) => wipedBy(wiping(`${PASSWORD}!`), deps.wiping)], // biome-ignore format: one case a line
    ['runs queued with the wrong one', (deps: ReturnType<typeof operating>) => queuedBy(queueing('bob', '2026', 'guess'), deps.queueing())], // biome-ignore format: one case a line
    ['recent runs without the password', (deps: ReturnType<typeof operating>) => recentBy(posting(OPERATOR_PATH, {}), deps.listing).then(aResponse)], // biome-ignore format: one case a line
    ['recent runs with the wrong one', (deps: ReturnType<typeof operating>) => recentBy(askingForRecent('guess'), deps.listing).then(aResponse)], // biome-ignore format: one case a line
  ])('refuses %s, and changes nothing', async (_case, asking) => {
    const deps = operating();
    const reference = await deps.store.open({ accessToken: 'a-token', expiresAt: NOW + 1 });

    await asked(deps.queue, 'carol', reference);

    expect(shown(await asking(deps))).toEqual({ outcome: { refused: 'That is not the password.' } });
    expect(await deps.store.list()).toHaveLength(1);
    expect(await deps.store.runs()).toHaveLength(1);
    expect(await deps.store.held(reference, NOW)).toBeDefined();
    expect(deps.queue.stateOf(reference)).toMatchObject({ state: 'running' });
    expect(lines).toEqual([]);
  });

  it('refuses a body that is not a form, reading none of it', async () => {
    const deps = operating();
    const sent = JSON.stringify({ password: PASSWORD });
    const request = new Request(`${ORIGIN}${WIPE_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(sent.length) },
      body: sent,
    });

    expect((await wipedBy(request, deps.wiping)).status).toBe(415);
    expect(await deps.store.list()).toHaveLength(1);
  });

  describe('wiping the store', () => {
    it('empties the store and the queue, signing everybody out, and logs the counts', async () => {
      const deps = operating();
      const reference = await deps.store.open({ accessToken: 'a-token', expiresAt: NOW + 1 });

      await asked(deps.queue, 'carol', reference);
      await asked(deps.queue, 'dave');

      expect(shown(await wipedBy(wiping(), deps.wiping))).toEqual({
        outcome: { wiped: { reports: 1, gathers: 2, runSets: 0, sessions: 1 }, dropped: 2 },
      });
      expect(await deps.store.list()).toEqual([]);
      expect(await deps.store.runs()).toEqual([]);
      expect(await deps.store.held(reference, NOW)).toBeUndefined();
      expect(deps.queue.stateOf(reference)).toBeUndefined();
      expect(lines).toEqual([
        expect.objectContaining({
          message: 'Store wiped',
          severity: 'INFO',
          reports: 1,
          gathers: 2,
          run_sets: 0,
          sessions: 1,
          runs_dropped: 2,
        }),
      ]);
    });

    it('empties the store where there is no queue, the service account being withheld', async () => {
      const deps = operating();

      const holding = async () => ({ store: deps.store, queue: undefined });

      expect(shown(await wipedBy(wiping(), { password: PASSWORD, holding }))).toMatchObject({
        outcome: { dropped: 0 },
      });
      expect(await deps.store.list()).toEqual([]);
    });
  });

  describe('listing recent runs', () => {
    const AN_HOUR = 3_600_000;
    const startedHoursAgo = (hours: number): string => new Date(NOW - hours * AN_HOUR).toISOString();
    const aRunOf = (username: string, hoursAgo: number, over: Partial<GatherRun> = {}): GatherRun => ({
      id: `${username}-${hoursAgo}`,
      username,
      year: '2026',
      instanceUrl: INSTANCE_URL,
      startedAt: startedHoursAgo(hoursAgo),
      sets: 0,
      ...over,
    });

    const listed = async (...runs: GatherRun[]) => {
      const deps = operating();

      for (const run of runs) await deps.store.keep(run);
      return aList(await recentBy(askingForRecent(), deps.listing));
    };

    it('lists the last 100 runs, newest first, each with whose and which year it was, and how far it got', async () => {
      const { runs, of } = await listed(...Array.from({ length: 101 }, (_, hoursAgo) => aRunOf(`user${hoursAgo}`, hoursAgo))); // biome-ignore format: one call a line

      expect(of).toBe(EVERY_SET);
      expect(runs).toHaveLength(100);
      expect(runs.map(({ username }) => username).slice(0, 3)).toEqual(['user0', 'user1', 'user2']);
      expect(runs.at(-1)).toEqual(aRunOf('user99', 99));
    });

    it('lists a run that stopped with when it ended, how many sets it reached and why it stopped', async () => {
      const stopped = aRunOf('bob', 2, {
        sets: 4,
        endedAt: startedHoursAgo(1),
        failure: 'Timeout on Project.mergeRequests',
      });

      expect(await listed(aRunOf('carol', 0), stopped)).toMatchObject({ runs: [aRunOf('carol', 0), stopped] });
    });

    it('is answered for no cache to keep, the list naming who gathered what', async () => {
      expect(await listed(aRunOf('bob', 0))).toMatchObject({ headers: { 'cache-control': 'no-store' } });
    });
  });

  describe('queueing runs', () => {
    it('queues every username for every year on the service’s queue, once each, and logs the counts', async () => {
      const deps = operating();

      expect(shown(await queuedBy(queueing('bob, carol\nCarol  dave', '2025 2026,2025'), deps.queueing()))).toEqual({
        outcome: { asked: 6, queued: 6, cooling: 0 },
      });
      expect((await deps.store.runs()).map(({ username, year }) => `${username}/${year}`).sort()).toEqual([
        'bob/2025',
        'bob/2026',
        'carol/2025',
        'carol/2026',
        'dave/2025',
        'dave/2026',
      ]);
      expect(lines).toEqual([
        expect.objectContaining({
          message: 'Runs queued',
          severity: 'INFO',
          accounts: 3,
          years: 2,
          queued: 6,
          cooling: 0,
        }),
      ]);
      expect(JSON.stringify(lines)).not.toMatch(/bob|carol|dave/i);
    });

    it('queues on the queue a subject’s own ask goes on, so asking for one already queued hands back that run', async () => {
      const deps = operating();

      await queuedBy(queueing('bob', '2026'), deps.queueing());

      expect(await asked(deps.queue, 'bob', 'bob’s-session')).toMatchObject({ state: 'running' });
      expect(await deps.store.runs()).toHaveLength(1);
    });

    it('logs what it queued before the store stopped answering, as well as failing', async () => {
      const deps = operating();
      let answering = 1;
      const queue: RunQueue = {
        ...deps.queue,
        ask: (of, by) => (answering-- > 0 ? deps.queue.ask(of, by) : Promise.reject(new Error('The store did not answer'))), // biome-ignore format: one double a line
      };

      await expect(
        queuedBy(queueing('bob carol', '2026'), deps.queueing({ running: async () => ({ queue, instanceUrl: INSTANCE_URL }) })), // biome-ignore format: one call a line
      ).rejects.toThrow('did not answer');
      expect(lines).toEqual([expect.objectContaining({ message: 'Runs queued', accounts: 2, queued: 1 })]);
    });

    it('counts a run that starts waiting on GitLab’s rate limit as queued', async () => {
      const limited = gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: { every: 1, times: 1, headers: () => ({ 'retry-after': '3600' }) } }); // biome-ignore format: one double a line
      const queue = aRunQueue(limited, aStore(), 2);
      const running = async () => ({ queue, instanceUrl: WORLD.instanceUrl });

      await asked(queue, 'carol', 'carol’s-session');
      await vi.waitFor(() => expect(queue.stateOf('carol’s-session')).toMatchObject({ state: 'waiting' }));

      expect(shown(await queuedBy(queueing('bob', '2026'), { password: PASSWORD, running, now: NOW }))).toEqual({
        outcome: { asked: 1, queued: 1, cooling: 0 },
      });
      await queue.stop();
    });

    it('counts a year stored within the cooldown as cooling, not queued', async () => {
      const store = aStore();
      const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);
      const running = async () => ({ queue, instanceUrl: WORLD.instanceUrl });

      await queue.ask({ username: WORLD.username, instanceUrl: WORLD.instanceUrl, year: WORLD.year });
      await vi.waitFor(async () => expect(await store.find(WORLD.username, String(WORLD.year))).toBeDefined());

      expect(
        shown(await queuedBy(queueing(WORLD.username, String(WORLD.year)), { password: PASSWORD, running, now: NOW })),
      ).toEqual({ outcome: { asked: 1, queued: 0, cooling: 1 } });
    });

    it.each([
      ['no username', '', '2026', 'Name each username'],
      ['a username GitLab would not issue', 'bob/../carol', '2026', 'Name each username'],
      ['no year', 'bob', '', 'Name each year'],
      ['a year after this one', 'bob', '2028', 'Name each year'],
      ['something that is not a year', 'bob', 'last', 'Name each year'],
      ['more runs than it queues at once', Array.from({ length: 501 }, (_, at) => `user${at}`).join(' '), '2025 2026', 'at most 1000'], // biome-ignore format: one case a line
    ])('refuses a batch with %s, queueing nothing', async (_case, usernames, years, said) => {
      const deps = operating();

      expect(shown(await queuedBy(queueing(usernames, years), deps.queueing()))).toEqual({
        outcome: { refused: expect.stringContaining(said) },
      });
      expect(await deps.store.runs()).toEqual([]);
      expect(lines).toEqual([]);
    });

    it('says runs are unavailable where the service account is withheld', async () => {
      const deps = operating();

      expect(shown(await queuedBy(queueing('bob', '2026'), deps.queueing({ running: async () => undefined })))).toEqual(
        {
          outcome: { refused: expect.stringContaining('unavailable') },
        },
      );
    });
  });
});
