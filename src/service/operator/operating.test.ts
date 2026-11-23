import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NEVER_ANSWERING } from '~/cli/testing/failing';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { instanceHealth } from '../logging/health';
import { aRunQueue, type RunQueue } from '../running/queue';
import { TEAM_YML } from '../season/team';
import { aRationing } from '../serving/rationing';
import type { GatherRun, Store, StoredReport } from '../serving/store';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore, EVERY_RUN } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { report } from '../testing/storeContract';
import { COOKIE_NAME } from './gate';
import {
  type Admitting,
  type Batching,
  batchedBy,
  OPERATOR_PATH,
  type Operating,
  type Operator,
  type Page,
  pageAt,
  type Queueing,
  queuedBy,
  RUNS_PATH,
  type Showing,
  TEAM_PATH,
  UNLOCK_PATH,
  type Unlocking,
  unlockingBy,
  WIPE_PATH,
  type Wiping,
  wipedBy,
} from './operating';
import { operatorOf } from './operators';
import type { Chunk } from './teamBatch';

const PASSWORD = 'a-gate-password-long-enough-to-hold';

const INSTANCE_URL = 'https://gitlab.example.com';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const ORIGIN = 'https://rebased.example.com';

const as =
  (who: Operator): Operating =>
  async () =>
    who;

const AN_OPERATOR = as('operator');

const membersIn = (yml: string, usernames: readonly string[]): string =>
  usernames.reduce(
    (all, username) =>
      `${all}- slug: ${username}\n  type: person\n  gitlab: ${username}\n  departments:\n  - Engineering\n`,
    yml,
  );

const THE_TEAM = Array.from({ length: 2000 }, (_, at) => `member${at}`);

const TEAM_YML_SERVED = `${membersIn('---\n', THE_TEAM)}- slug: core
  type: person
  gitlab: Core-Member
  departments:
  - Core Team
- slug: luke
  type: person
  gitlab: ".luke"
- slug: again
  type: person
  gitlab: MEMBER0
- slug: vacancy
  type: vacancy
  gitlab:
  departments:
  - Engineering
`;

const EVERYONE = THE_TEAM.length + 2;

const serving =
  (answer: () => Response | Promise<Response> = () => new Response(TEAM_YML_SERVED)): typeof fetch =>
  async (input) =>
    String(input) === TEAM_YML ? answer() : new Response(null, { status: 404 });

const operating = (gated = true, operator: Operating = AN_OPERATOR, store = aStore(report()), atOnce = 1) => {
  const password = gated ? PASSWORD : undefined;
  const queue = aRunQueue(NEVER_ANSWERING, store, atOnce, () => NOW);
  const admitting: Admitting = { password, operator };
  const wiping: Wiping = { ...admitting, holding: async () => ({ store, queue }) };
  const queueing = (over: Partial<Queueing> = {}): Queueing => ({
    ...admitting,
    running: async () => ({ queue, instanceUrl: INSTANCE_URL }),
    now: NOW,
    ...over,
  });
  const showing: Showing = { ...admitting, store: () => store, send: serving() };
  const batching = (over: Partial<Batching> = {}): Batching => ({
    ...queueing(),
    store: () => store,
    send: serving(),
    ...over,
  });

  return { store, queue, admitting, wiping, queueing, showing, batching };
};

const posting = (path: string, fields: Record<string, string>, cookie: string | null = null): Request => {
  const sent = new URLSearchParams(fields).toString();

  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'content-length': String(sent.length),
      ...(cookie === null ? {} : { cookie }),
    },
    body: sent,
  });
};

const unlocking = (password = PASSWORD): Request => posting(UNLOCK_PATH, { password });

const unlockedBy = async (admitting: Admitting): Promise<string> => {
  const answer = aResponse(await unlockingBy(unlocking(admitting.password), admitting));

  return `theme=dark; ${(answer.headers.get('set-cookie') ?? '').split(';')[0]}`;
};

let unlockedCookie: string;

beforeEach(async () => {
  unlockedCookie = await unlockedBy(operating().admitting);
});

const reading = (search = '', cookie: string | null = unlockedCookie): Request =>
  new Request(`${ORIGIN}${OPERATOR_PATH}${search}`, { headers: cookie === null ? {} : { cookie } });

const wiping = (cookie: string | null = unlockedCookie): Request => posting(WIPE_PATH, {}, cookie);

const queueing = (usernames: string, years: string, cookie: string | null = unlockedCookie): Request =>
  posting(RUNS_PATH, { usernames, years }, cookie);

const batched = (chunk: number | string, action: string, cookie: string | null = unlockedCookie): Request =>
  posting(TEAM_PATH, { chunk: String(chunk), action }, cookie);

function aResponse(answer: Response | object): Response {
  if (!(answer instanceof Response)) throw new Error('Answered a page where it should have answered without');
  return answer;
}

const aPage = (answer: Response | Page): Page => {
  if (answer instanceof Response) throw new Error(`Answered ${answer.status} where it should have shown the page`);
  return answer;
};

const aForm = (answer: Response | Unlocking): Unlocking => {
  if (answer instanceof Response) throw new Error(`Answered ${answer.status} where it should have shown the form`);
  return answer;
};

const shown = async (answer: Response) => {
  expect(answer.status).toBe(303);
  const back = new URL(answer.headers.get('location') ?? '', ORIGIN);

  expect(back.origin).toBe(ORIGIN);
  return aPage(await pageAt(reading(back.search), operating().showing)).outcome;
};

const asked = (queue: RunQueue, username: string, by?: string) =>
  queue.ask({ username, instanceUrl: INSTANCE_URL, year: 2026 }, by);

let lines: Record<string, unknown>[];

beforeEach(() => {
  lines = writtenLines();
});

describe('the operator page', () => {
  it('answers 404 where no gate is set', async () => {
    expect(await pageAt(reading(), operating(false).showing)).toMatchObject({ status: 404 });
  });

  it('shows nothing done, where nothing was, and is answered for no cache to keep', async () => {
    expect(await pageAt(reading(), operating().showing)).toMatchObject({
      outcome: undefined,
      headers: { 'cache-control': 'no-store' },
    });
  });

  it.each([
    ['a refusal it never gives', '?refused=constructor'],
    ['a count that is not one', '?asked=6&queued=-1&cooling=0'],
  ])('shows nothing done for %s', async (_case, search) => {
    expect(aPage(await pageAt(reading(search), operating().showing)).outcome).toBeUndefined();
  });

  const EVERY_WAY_IN = [
    ['the page', (deps: ReturnType<typeof operating>) => pageAt(reading(), deps.showing).then(aResponse)],
    ['the gate', (deps: ReturnType<typeof operating>) => unlockingBy(unlocking(), deps.admitting).then(aResponse)],
    ['a wipe', (deps: ReturnType<typeof operating>) => wipedBy(wiping(), deps.wiping)],
    ['runs queued', (deps: ReturnType<typeof operating>) => queuedBy(queueing('bob', '2026'), deps.queueing())],
    ['a chunk run', (deps: ReturnType<typeof operating>) => batchedBy(batched(1, 'run'), deps.batching())],
  ] as const;

  it.each(EVERY_WAY_IN)('answers 404 to %s where no gate is set, and changes nothing', async (_case, asking) => {
    const deps = operating(false);

    expect((await asking(deps)).status).toBe(404);
    expect(await deps.store.list()).toHaveLength(1);
    expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
  });

  it.each(EVERY_WAY_IN)(
    'answers 404 to %s asked by anybody who does not operate, changing nothing',
    async (_case, asking) => {
      const deps = operating(true, as('nobody'));

      expect((await asking(deps)).status).toBe(404);
      expect(await deps.store.list()).toHaveLength(1);
      expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
    },
  );

  it.each(EVERY_WAY_IN)('answers 503 to %s where the instance does not say who is signed in', async (_case, asking) => {
    const deps = operating(true, as('unanswered'));

    expect((await asking(deps)).status).toBe(503);
    expect(await deps.store.list()).toHaveLength(1);
  });

  it('reads none of the body sent by anybody who does not operate', async () => {
    const deps = operating(true, as('nobody'));
    const asked = [queueing('bob', '2026'), unlocking()];

    await queuedBy(asked[0], deps.queueing());
    await unlockingBy(asked[1], deps.admitting);

    expect(asked.map(({ bodyUsed }) => bodyUsed)).toEqual([false, false]);
  });

  it('reaches neither the store nor the queue where no gate is set', async () => {
    const unreachable = () => Promise.reject(new Error('reached'));
    const ungated = { password: undefined, operator: AN_OPERATOR };

    expect((await wipedBy(wiping(), { ...ungated, holding: unreachable })).status).toBe(404);
    expect((await queuedBy(queueing('bob', '2026'), { ...ungated, running: unreachable })).status).toBe(404);
    expect(
      (
        await batchedBy(batched(1, 'run'), {
          ...ungated,
          running: unreachable,
          store: () => {
            throw new Error('reached');
          },
          send: unreachable,
        })
      ).status,
    ).toBe(404);
    expect(
      await pageAt(reading(), {
        ...ungated,
        store: () => {
          throw new Error('reached');
        },
        send: unreachable,
      }),
    ).toMatchObject({ status: 404 });
  });

  it('asks who operates afresh for a write, and leaves a read to the answer at hand', async () => {
    const afresh: (boolean | undefined)[] = [];
    const deps = operating(true, async (_request, asking = {}) => {
      afresh.push(asking.afresh);
      return 'operator';
    });

    await pageAt(reading(), deps.showing);
    await wipedBy(wiping(), deps.wiping);

    expect(afresh).toEqual([undefined, true]);
  });

  it('refuses a body that is not a form, reading none of it', async () => {
    const deps = operating();
    const sent = JSON.stringify({ usernames: 'bob', years: '2026' });
    const request = new Request(`${ORIGIN}${RUNS_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(sent.length), cookie: unlockedCookie },
      body: sent,
    });

    expect((await queuedBy(request, deps.queueing())).status).toBe(415);
    expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
  });
});

describe('the gate in front of it', () => {
  it('asks an operator for the password, for no cache to keep', async () => {
    expect(await unlockingBy(new Request(`${ORIGIN}${UNLOCK_PATH}`), operating().admitting)).toEqual({
      refused: false,
      headers: { 'cache-control': 'no-store' },
    });
  });

  it('sends an operator who gives it to the page, holding a cookie that carries no password', async () => {
    const answer = aResponse(await unlockingBy(unlocking(), operating().admitting));
    const cookie = answer.headers.get('set-cookie') ?? '';

    expect(answer.status).toBe(303);
    expect(answer.headers.get('location')).toBe(OPERATOR_PATH);
    expect(cookie).toMatch(new RegExp(`^${COOKIE_NAME}=[0-9a-f]{64};`));
    expect(cookie).not.toContain(PASSWORD);
  });

  it('is sent only to the operator’s routes, over https, and kept from scripts and other sites', async () => {
    const cookie = aResponse(await unlockingBy(unlocking(), operating().admitting)).headers.get('set-cookie') ?? '';

    expect(
      cookie.split('; '),
      'a deployment terminates TLS in front of this, so the request arrives over http and the scheme it carries says nothing about the browser’s. Asking it, or a header a proxy set, is a way to be talked out of Secure.',
    ).toEqual(expect.arrayContaining([`Path=${OPERATOR_PATH}`, 'HttpOnly', 'SameSite=Lax', 'Secure']));
  });

  it.each([
    ['without the password', {}],
    ['with the wrong one', { password: `${PASSWORD}!` }],
  ])('refuses an operator %s, and hands out no cookie', async (_case, fields) => {
    expect(aForm(await unlockingBy(posting(UNLOCK_PATH, fields), operating().admitting))).toMatchObject({
      refused: true,
    });
  });

  it('refuses a password sent as something other than a form, reading none of it', async () => {
    const sent = JSON.stringify({ password: PASSWORD });
    const request = new Request(`${ORIGIN}${UNLOCK_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(sent.length) },
      body: sent,
    });

    expect(aResponse(await unlockingBy(request, operating().admitting)).status).toBe(415);
  });

  const LOCKED = [
    ['nothing unlocked', null],
    ['another cookie', 'theme=dark'],
    ['the password itself as the cookie', `${COOKIE_NAME}=${PASSWORD}`],
  ] as const;

  it.each(LOCKED)('sends an operator holding %s from the page to the gate', async (_case, cookie) => {
    const answer = aResponse(await pageAt(reading('', cookie), operating().showing));

    expect(answer.status).toBe(303);
    expect(answer.headers.get('location')).toBe(UNLOCK_PATH);
  });

  it('sends an operator holding a cookie unlocked under another password to the gate', async () => {
    const elsewhere = await unlockedBy({ ...operating().admitting, password: 'another-password-that-is-long-enough' });

    expect(aResponse(await pageAt(reading('', elsewhere), operating().showing)).status).toBe(303);
  });

  it.each(LOCKED)(
    'sends an operator holding %s to the gate from a wipe or a queue, changing nothing',
    async (_case, cookie) => {
      const deps = operating();

      expect((await wipedBy(wiping(cookie), deps.wiping)).headers.get('location')).toBe(UNLOCK_PATH);
      expect((await queuedBy(queueing('bob', '2026', cookie), deps.queueing())).headers.get('location')).toBe(
        UNLOCK_PATH,
      );
      expect((await batchedBy(batched(1, 'run', cookie), deps.batching())).headers.get('location')).toBe(UNLOCK_PATH);
      expect(await deps.store.list()).toHaveLength(1);
      expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
      expect(lines).toEqual([]);
    },
  );
});

describe('wiping the store', () => {
  it('empties the store and the queue, signing everybody out, and logs the counts', async () => {
    const deps = operating();
    const reference = await deps.store.open({ accessToken: 'a-token', expiresAt: NOW + 1 });

    await asked(deps.queue, 'carol', reference);
    await asked(deps.queue, 'dave');

    await wipedBy(wiping(), deps.wiping);

    expect(await deps.store.list()).toEqual([]);
    expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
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

    await wipedBy(wiping(), { ...deps.admitting, holding });

    expect(await deps.store.list()).toEqual([]);
    expect(lines).toEqual([expect.objectContaining({ message: 'Store wiped', runs_dropped: 0 })]);
  });

  it('sends the operator to the front page, the session that named them an operator being wiped too', async () => {
    const deps = operating();
    const operator = operatorOf(
      { application: THE_INSTANCE, sessions: deps.store, send: anInstance().send, now: NOW, rationing: aRationing(() => NOW), health: instanceHealth() }, // biome-ignore format: one double a line
      { REBASED_OPERATORS: A_USER.username },
    );
    const signedIn = `${SESSION}=${await deps.store.open({ accessToken: 'an-access-token', expiresAt: NOW + 3_600_000 })}`;
    const cookie = `${signedIn}; ${unlockedCookie}`;

    const answer = await wipedBy(wiping(cookie), { ...deps.wiping, operator });

    expect(answer.status).toBe(303);
    expect(answer.headers.get('location')).toBe('/');
    expect(await operator(reading('', cookie))).toBe('nobody');
  });
});

describe('the recent runs the page lists', () => {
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
    return aPage(await pageAt(reading(), deps.showing)).recent;
  };

  it('are the last 100, newest first, each with whose and which year it was, and how far it got', async () => {
    const { runs } = await listed(...Array.from({ length: 101 }, (_, hoursAgo) => aRunOf(`user${hoursAgo}`, hoursAgo))); // biome-ignore format: one call a line

    expect(runs).toHaveLength(100);
    expect(runs.map(({ username }) => username).slice(0, 3)).toEqual(['user0', 'user1', 'user2']);
    expect(runs.at(-1)).toEqual(aRunOf('user99', 99));
  });

  it('include one that stopped with when it ended, how many sets it reached and why it stopped', async () => {
    const stopped = aRunOf('bob', 2, {
      sets: 4,
      endedAt: startedHoursAgo(1),
      failure: 'timed out',
    });

    expect(await listed(aRunOf('carol', 0), stopped)).toMatchObject({ runs: [aRunOf('carol', 0), stopped] });
  });
});

describe('queueing runs', () => {
  it('queues every username for every year on the service’s queue, once each, and logs the counts', async () => {
    const deps = operating();

    expect(await shown(await queuedBy(queueing('bob, carol\nCarol  dave', '2025 2026,2025'), deps.queueing()))).toEqual(
      {
        asked: 6,
        queued: 6,
        cooling: 0,
      },
    );
    expect((await deps.store.runs(EVERY_RUN)).map(({ username, year }) => `${username}/${year}`).sort()).toEqual([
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
    expect(await deps.store.runs(EVERY_RUN)).toHaveLength(1);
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

    expect(await shown(await queuedBy(queueing('bob', '2026'), operating().queueing({ running })))).toEqual({
      asked: 1,
      queued: 1,
      cooling: 0,
    });
    await queue.stop();
  });

  it('counts a year stored within the cooldown as cooling, not queued', async () => {
    const store = aStore();
    const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);
    const running = async () => ({ queue, instanceUrl: WORLD.instanceUrl });

    await queue.ask({ username: WORLD.username, instanceUrl: WORLD.instanceUrl, year: WORLD.year });
    await vi.waitFor(async () => expect(await store.list()).toHaveLength(1));

    expect(
      await shown(await queuedBy(queueing(WORLD.username, String(WORLD.year)), operating().queueing({ running }))),
    ).toEqual({ asked: 1, queued: 0, cooling: 1 });
  });

  it.each([
    ['no username', '', '2026', 'Name each username'],
    ['a username GitLab would not issue', 'bob/../carol', '2026', 'Name each username'],
    ['no year', 'bob', '', 'Name each year'],
    ['a year after this one', 'bob', '2028', 'Name each year'],
    ['a year before 2025', 'bob', '2024 2026', 'from 2025'],
    ['something that is not a year', 'bob', 'last', 'Name each year'],
    ['more runs than it queues at once', Array.from({ length: 501 }, (_, at) => `user${at}`).join(' '), '2025 2026', 'at most 1000'], // biome-ignore format: one case a line
  ])('refuses a batch with %s, queueing nothing', async (_case, usernames, years, said) => {
    const deps = operating();

    expect(await shown(await queuedBy(queueing(usernames, years), deps.queueing()))).toEqual({
      refused: expect.stringContaining(said),
    });
    expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
    expect(lines).toEqual([]);
  });

  it('says runs are unavailable where the service account is withheld', async () => {
    const deps = operating();

    expect(
      await shown(await queuedBy(queueing('bob', '2026'), deps.queueing({ running: async () => undefined }))),
    ).toEqual({
      refused: expect.stringContaining('unavailable'),
    });
  });
});

describe('the team batch', () => {
  const CHUNKS = Array.from({ length: 10 }, (_, at) => at + 1);
  const EVERY_USERNAME = [...THE_TEAM, 'core-member', '.luke'];

  const chunksOn = async (showing: Showing): Promise<readonly Chunk[]> => {
    const { batch } = aPage(await pageAt(reading(), showing));

    if ('unread' in batch) throw new Error(`team.yml was not read: ${batch.unread}`);
    return batch.chunks;
  };

  const COUNTS = ['stored', 'going', 'stopped', 'notRun'] as const;

  const total = (chunks: readonly Chunk[], count: 'people' | (typeof COUNTS)[number]): number =>
    chunks.reduce((all, chunk) => all + chunk[count], 0);

  const everyChunk = async (deps: ReturnType<typeof operating>, action: string, over: Partial<Batching> = {}) => {
    const outcomes: unknown[] = [];

    for (const chunk of CHUNKS)
      outcomes.push(await shown(await batchedBy(batched(chunk, action), deps.batching(over))));
    return outcomes;
  };

  const queuedIn = (outcomes: unknown[]): number =>
    outcomes.reduce<number>((all, outcome) => all + ((outcome as { queued: number }).queued ?? 0), 0);

  const stored = (usernames: readonly string[], over: Partial<StoredReport> = {}): StoredReport[] =>
    usernames.map((username) => report({ subjectId: `gid://gitlab/User/${username}`, username, ...over }));

  const aRunOf = (username: string, over: Partial<GatherRun> = {}): GatherRun => ({
    id: `${username}-${over.failure ?? 'going'}`,
    username,
    year: '2026',
    instanceUrl: INSTANCE_URL,
    startedAt: new Date(NOW - 60_000).toISOString(),
    sets: 0,
    ...over,
  });

  const STOPPED = { endedAt: new Date(NOW).toISOString(), failure: 'refused' } as const;

  const keeping = async (store: Store, runs: GatherRun[]): Promise<Store> => {
    for (const run of runs) await store.keep(run);
    return store;
  };

  it('shows ten chunks of everyone team.yml names, Core Team included and each username once, none of them run', async () => {
    const chunks = await chunksOn(operating().showing);

    expect(chunks.map(({ chunk }) => chunk)).toEqual(CHUNKS);
    expect(total(chunks, 'people')).toBe(EVERYONE);
    expect(chunks.filter(({ people, notRun, state }) => people > 0 && notRun === people && state === 'not run')).toHaveLength(10); // biome-ignore format: one assertion a line
  });

  it('keeps each chunk’s people however team.yml reorders or grows', async () => {
    const deps = operating();
    const before = await chunksOn(deps.showing);

    await batchedBy(batched(4, 'run'), deps.batching());
    const reordered = serving(() => new Response(membersIn('---\n', [...EVERY_USERNAME].reverse().concat('newcomer'))));
    const after = await chunksOn({ ...deps.showing, send: reordered });

    expect(after.map(({ going }) => going)).toEqual(CHUNKS.map((chunk) => (chunk === 4 ? before[3].people : 0)));
    expect(total(after, 'people')).toBe(EVERYONE + 1);
  });

  it('counts each person by their 2026 report, held or not, and by their runs, as the store has them', async () => {
    const store = await keeping(
      aStore(...stored(['member0']), ...stored(['member1'], { revealed: false }), ...stored(['member2'], { year: '2025' })), // biome-ignore format: one store a line
      [aRunOf('member3'), aRunOf('member4', STOPPED), aRunOf('member5', STOPPED), aRunOf('MEMBER5')],
    );
    const chunks = await chunksOn(operating(true, AN_OPERATOR, store).showing);

    expect(COUNTS.map((count) => total(chunks, count))).toEqual([2, 2, 1, EVERYONE - 5]);
  });

  it('is done where everyone in a chunk is stored, and done with some stopped where the rest stopped', async () => {
    const store = await keeping(
      aStore(...stored(EVERY_USERNAME.slice(1))),
      EVERY_USERNAME.map((username) => aRunOf(username, STOPPED)),
    );
    const chunks = await chunksOn(operating(true, AN_OPERATOR, store).showing);

    expect(chunks.map(({ state }) => state).sort()).toEqual([...Array(9).fill('done'), 'stopped']);
    expect(chunks.find(({ state }) => state === 'stopped')).toMatchObject({ stopped: 1, going: 0, notRun: 0 });
  });

  it('queues 2026 for each person with no stored report and no run going, once, and logs the counts', async () => {
    const store = await keeping(
      aStore(...stored(THE_TEAM.slice(0, 50)), ...stored(THE_TEAM.slice(50, 100), { revealed: false })),
      THE_TEAM.slice(100, 150).map((username) => aRunOf(username)),
    );
    const deps = operating(true, AN_OPERATOR, store);

    const first = await everyChunk(deps, 'run');
    const again = await everyChunk(deps, 'run');

    expect(queuedIn(first)).toBe(EVERYONE - 150);
    expect(first.map((outcome) => (outcome as { chunkRun: number }).chunkRun)).toEqual(CHUNKS);
    expect(queuedIn(again)).toBe(0);
    expect((await store.runs(Number.MAX_SAFE_INTEGER)).filter(({ year }) => year === '2026')).toHaveLength(
      EVERYONE - 100,
    );
    expect((await chunksOn(deps.showing)).map(({ state }) => state)).toEqual(Array(10).fill('running'));
    expect(lines.filter(({ message }) => message === 'Team batch queued')).toHaveLength(20);
    expect(lines[0]).toMatchObject({ severity: 'INFO', chunk: 1, people: expect.any(Number), queued: expect.any(Number) }); // biome-ignore format: one assertion a line
    expect(JSON.stringify(lines)).not.toMatch(/member|luke|core/i);
  });

  it('stops a chunk by calling off its queued runs, recorded as stopped, leaving its running one and other chunks be', async () => {
    const deps = operating();

    const ran = (await shown(await batchedBy(batched(3, 'run'), deps.batching()))) as { queued: number };
    await batchedBy(batched(4, 'run'), deps.batching());

    expect(await shown(await batchedBy(batched(3, 'stop'), deps.batching()))).toEqual({ chunkStopped: 3, calledOff: ran.queued - 1 }); // biome-ignore format: one assertion a line
    expect(await shown(await batchedBy(batched(3, 'stop'), deps.batching()))).toEqual({
      chunkStopped: 3,
      calledOff: 0,
    });
    const [, , third, fourth] = await chunksOn(deps.showing);

    expect(third).toMatchObject({ going: 1, stopped: ran.queued - 1, notRun: 0, state: 'running' });
    expect(fourth).toMatchObject({ going: fourth.people, state: 'running' });
    expect(lines).toContainEqual(expect.objectContaining({ message: 'Team batch stopped', chunk: 3, called_off: ran.queued - 1 })); // biome-ignore format: one assertion a line
  });

  it('reruns a chunk with some stopped, queueing only those not stored', async () => {
    const store = await keeping(
      aStore(...stored(THE_TEAM.slice(0, 100))),
      EVERY_USERNAME.map((username) => aRunOf(username, STOPPED)),
    );
    const deps = operating(true, AN_OPERATOR, store, 2);

    expect((await chunksOn(deps.showing)).map(({ state }) => state)).toEqual(Array(10).fill('stopped'));
    expect(queuedIn(await everyChunk(deps, 'run'))).toBe(EVERYONE - 100);
  });

  it('stores every run it queues held, which no answer reaches until its subject asks', async () => {
    const store = aStore(...stored(EVERY_USERNAME));
    const deps = operating(true, AN_OPERATOR, store);
    const queue = aRunQueue(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), store, 1);
    const send = serving(() => new Response(membersIn(TEAM_YML_SERVED, [WORLD.username])));

    expect(queuedIn(await everyChunk(deps, 'run', { send, running: async () => ({ queue, instanceUrl: WORLD.instanceUrl }) }))).toBe(1); // biome-ignore format: one assertion a line
    await vi.waitFor(async () => expect((await store.list()).some(({ username }) => username === WORLD.username)).toBe(true)); // biome-ignore format: one wait a line

    expect(await store.find(WORLD.username, '2026')).toBeUndefined();
  });

  it.each([
    ['does not answer', () => Promise.reject(new TypeError('fetch failed')), 'did not answer', 'unanswered'],
    ['answers with an error', () => new Response(null, { status: 503 }), 'answered 503', 'refused'],
    ['is not team.yml', () => new Response('<html>Moved</html>'), 'names 0 usernames', 'too few'],
    ['names too few', () => new Response(membersIn('---\n', THE_TEAM.slice(1))), 'names 1999 usernames, fewer than 2000', 'too few'], // biome-ignore format: one case a line
  ])('says why and queues nothing where team.yml %s', async (_case, answer, said, why) => {
    const deps = operating();
    const send = serving(answer);

    expect(aPage(await pageAt(reading(), { ...deps.showing, send })).batch).toEqual({ unread: expect.stringContaining(said), why }); // biome-ignore format: one assertion a line
    for (const action of ['run', 'stop']) {
      expect(await shown(await batchedBy(batched(2, action), deps.batching({ send })))).toEqual({ refused: expect.stringContaining('team.yml could not be read') }); // biome-ignore format: one assertion a line
    }
    expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
    expect(lines).toEqual([expect.objectContaining({ message: 'Team batch refused', chunk: 2, why }), expect.objectContaining({ why })]); // biome-ignore format: one assertion a line
  });

  it.each([
    ['no chunk', '', 'run'],
    ['chunk 0', '0', 'run'],
    ['chunk 11', '11', 'stop'],
    ['a chunk that is not a number', '1.5', 'run'],
    ['something other than run or stop', '1', 'rerun'],
  ])('refuses %s, queueing nothing', async (_case, chunk, action) => {
    const deps = operating();

    expect(await shown(await batchedBy(batched(chunk, action), deps.batching()))).toEqual({ refused: expect.stringContaining('chunk from 1 to 10') }); // biome-ignore format: one assertion a line
    expect(await deps.store.runs(EVERY_RUN)).toEqual([]);
    expect(lines).toEqual([]);
  });

  it('says runs are unavailable where the service account is withheld', async () => {
    expect(await shown(await batchedBy(batched(1, 'run'), operating().batching({ running: async () => undefined })))).toEqual({ refused: expect.stringContaining('unavailable') }); // biome-ignore format: one assertion a line
  });
});
