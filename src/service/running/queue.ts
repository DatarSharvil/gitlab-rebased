import { GitLabApiClient, type GitLabTransport } from '~/cli/client';
import { ApiRequestError } from '~/cli/run/request_failure';
import { usernameKey } from '~/shared/usernames';
import { EVERY_SET } from '../gather/gathering';
import { theStoreHealth } from '../logging/health';
import { type Meters, theMeters } from '../metrics/meters';
import { theServiceAccount } from '../serving/serviceAccount';
import { type GatherRun, type Store, theStore, type Wiped } from '../serving/store';
import { aRun, gatherOnServer, type RunOf } from './gathering';

const AT_ONCE = 'REBASED_SERVER_RUNS_AT_ONCE';

const DEFAULT_AT_ONCE = 10;

export type RunState =
  | { readonly state: 'queued'; readonly position: number }
  | { readonly state: 'running'; readonly sets: number; readonly of: number }
  | { readonly state: 'stored'; readonly at: string }
  | { readonly state: 'stopped' };

export interface RunQueue {
  ask(of: RunOf, by?: string): Promise<RunState | { readonly state: 'cooling'; readonly until: number }>;
  stateOf(by: string): RunState | undefined;
  drop(of: Pick<RunOf, 'username' | 'year'>, whileHeld?: () => Promise<void>): Promise<void>;
  wipe(): Promise<{ readonly wiped: Wiped; readonly dropped: number }>;
  stop(): Promise<void>;
  resume(): Promise<void>;
}

interface Held {
  readonly of: RunOf;
  run: GatherRun;
  dropped: boolean;
  started: boolean;
  readonly writing: Set<Promise<void>>;
}

const DROPPED = 'The year was taken down';

const WIPED = 'The store was wiped';

const NEITHER_RETRIED_NOR_REDACTED = 410;

const SESSIONS_LAST_AT_MOST_MS = 86_400_000;

const COOLDOWN_MS = 600_000;

const SHUT_DOWN = 'The service shut down before the run ended';

const STOPPED_ANSWERING = 'The service stopped answering before the run ended';

const RESUMES_EVERY_MS = 60_000;

const QUIET_FOR_MS = 3 * RESUMES_EVERY_MS;

const RESUMES_WITHIN_MS = 86_400_000;

const keyOf = ({ username, year }: { readonly username: string; readonly year: string | number }): string =>
  `${usernameKey(username)}/${year}`;

export const runsAtOnce = (env: Record<string, string | undefined> = process.env): number => {
  const set = Number(env[AT_ONCE]);

  return Number.isInteger(set) && set > 0 ? set : DEFAULT_AT_ONCE;
};

const MOST_PAUSES = 20;

const isALimit = (cause: unknown): cause is ApiRequestError & { retryAfterMs: number } =>
  cause instanceof ApiRequestError && cause.status === 429 && cause.retryAfterMs !== undefined;

/** A 429 is sent again here rather than handed to the client, whose few attempts a burst would use up. */
const pausedOnALimit = (transport: GitLabTransport, meters: Meters): GitLabTransport => {
  let until = 0;

  const sending = async <T>(signal: AbortSignal, send: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    for (let paused = 0; ; paused += 1) {
      let waited = false;

      for (let left = until - Date.now(); left > 0; left = until - Date.now()) {
        waited = true;
        await new Promise((resume) => setTimeout(resume, left));
      }
      try {
        return await send(waited ? AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS) : signal);
      } catch (cause) {
        if (!isALimit(cause)) throw cause;
        meters.limited();
        until = Math.max(until, Date.now() + cause.retryAfterMs);
        if (paused === MOST_PAUSES) throw cause;
      }
    }
  };

  return {
    gql: (query, variables, signal) => sending(signal, (sent) => transport.gql(query, variables, sent)),
    rest: (url, signal, auth) => sending(signal, (sent) => transport.rest(url, sent, auth)),
  };
};

export const aRunQueue = (
  instance: GitLabTransport,
  into: Store,
  atOnce: number,
  now: () => number = Date.now,
  meters: Meters = theMeters,
): RunQueue => {
  const through = pausedOnALimit(instance, meters);
  const held = new Map<string, Held>();
  const askedFor = new Map<string, string>();
  const waiting: Held[] = [];
  const dropping = new Map<string, Promise<unknown>>();
  let wiping: Promise<unknown> | undefined;
  let wipes = 0;
  let running = 0;
  let stopping = false;

  const written = (each: Held, write: () => Promise<void>): Promise<void> => {
    if (each.dropped) return Promise.resolve();
    const going = write();

    each.writing.add(going);
    return going.finally(() => each.writing.delete(going));
  };

  const start = (each: Held): void => {
    const watched: Store = {
      ...into,
      keep: (run) =>
        written(each, async () => {
          if (stopping) return;
          each.run = run;
          await into.keep(run);
        }),
      save: (stored) =>
        written(each, async () => {
          if (!stopping) await into.save(stored);
        }),
      dropSets: (subject, year) =>
        written(each, async () => {
          if (!stopping) await into.dropSets(subject, year);
        }),
      saveSet: (saved, at) => written(each, () => into.saveSet(saved, at)),
    };
    const unlessDropped = <T>(send: () => Promise<T>): Promise<T> =>
      each.dropped ? Promise.reject(new ApiRequestError(DROPPED, { status: NEITHER_RETRIED_NOR_REDACTED })) : send();
    const asking: GitLabTransport = {
      gql: (query, variables, signal) => unlessDropped(() => through.gql(query, variables, signal)),
      rest: (url, signal, auth) => unlessDropped(() => through.rest(url, signal, auth)),
    };

    running += 1;
    each.started = true;
    gatherOnServer(each.of, asking, watched, now, meters, each.run, () => each.dropped)
      .catch((cause: unknown) => {
        each.run = { ...each.run, endedAt: new Date(now()).toISOString(), failure: 'The store did not answer' };
        theStoreHealth.failed(cause);
      })
      .finally(() => {
        running -= 1;
        startWhatFits();
      });
  };

  const startWhatFits = (): void => {
    while (running < atOnce && !stopping) {
      const next = waiting.shift();

      if (next === undefined) break;
      start(next);
    }
    meters.queued(waiting.length, running);
  };

  const queued = async (of: RunOf): Promise<Held> => {
    const each: Held = { of, run: aRun(of, now()), dropped: false, started: false, writing: new Set() };

    held.set(keyOf(of), each);
    await written(each, () => into.keep(each.run)).catch((cause: unknown) => {
      held.delete(keyOf(of));
      throw cause;
    });
    if (each.dropped) return each;
    waiting.push(each);
    startWhatFits();
    await into.beat([each.run.id], now()).catch((cause: unknown) => theStoreHealth.failed(cause));
    return each;
  };

  const dropFrom = (each: Held, why: string): void => {
    if (!each.started && each.run.endedAt === undefined) meters.gathered('dropped');
    each.dropped = true;
    each.run = { ...each.run, endedAt: each.run.endedAt ?? new Date(now()).toISOString(), failure: why };
    if (waiting.includes(each)) waiting.splice(waiting.indexOf(each), 1);
    meters.queued(waiting.length, running);
  };

  const unfinished = (): Held[] => [...held.values()].filter(({ run }) => run.endedAt === undefined);

  const ago = (at: string | undefined): number => (at === undefined ? 0 : now() - Date.parse(at));

  const stateIn = (each: Held): RunState => {
    const { run } = each;

    if (each.dropped) return { state: 'stopped' };
    if (waiting.includes(each)) return { state: 'queued', position: waiting.indexOf(each) + 1 };
    if (run.endedAt === undefined) return { state: 'running', sets: run.sets, of: EVERY_SET };
    return run.failure === undefined ? { state: 'stored', at: `/${run.username}/${run.year}` } : { state: 'stopped' };
  };

  return {
    ask: async (of, by) => {
      const key = keyOf(of);

      if (wiping !== undefined) await wiping;
      if (dropping.has(key)) await dropping.get(key);
      if (stopping) return { state: 'stopped' };
      const { endedAt, failure } = held.get(key)?.run ?? {};

      if (endedAt !== undefined && failure === undefined && ago(endedAt) < COOLDOWN_MS) {
        return { state: 'cooling', until: Date.parse(endedAt) + COOLDOWN_MS };
      }
      for (const [at, { run }] of held) if (ago(run.endedAt) > SESSIONS_LAST_AT_MOST_MS) held.delete(at);
      for (const [who, at] of askedFor) if (!held.has(at)) askedFor.delete(who);
      if (by !== undefined) askedFor.set(by, key);

      const going = held.get(key);

      return stateIn(going !== undefined && going.run.endedAt === undefined ? going : await queued(of));
    },
    stateOf: (by) => {
      const each = held.get(askedFor.get(by) ?? '');

      return each === undefined ? undefined : stateIn(each);
    },
    drop: async (of, whileHeld = async () => undefined) => {
      const key = keyOf(of);
      const each = held.get(key);
      const going = (async () => {
        if (each !== undefined && !each.dropped) {
          dropFrom(each, DROPPED);
          await Promise.allSettled(each.writing);
        }
        await whileHeld();
      })();
      const settled = Promise.allSettled([going]);

      dropping.set(key, settled);
      try {
        await going;
      } finally {
        if (dropping.get(key) === settled) dropping.delete(key);
      }
    },
    wipe: async () => {
      const every = [...held.values()];
      const dropped = unfinished().length;

      wipes += 1;
      for (const each of every) if (!each.dropped) dropFrom(each, WIPED);
      held.clear();
      askedFor.clear();

      const wiped = Promise.allSettled(every.flatMap(({ writing }) => [...writing])).then(() => into.wipe());
      const settled = Promise.allSettled([wiped]);

      wiping = settled;
      try {
        return { wiped: await wiped, dropped };
      } finally {
        if (wiping === settled) wiping = undefined;
      }
    },
    stop: async () => {
      stopping = true;
      waiting.length = 0;
      const at = now();
      const stopped = unfinished();

      for (const each of stopped) {
        each.run = { ...each.run, endedAt: new Date(at).toISOString(), failure: SHUT_DOWN };
        meters.gathered('stopped');
      }
      await into.interrupt(
        stopped.map(({ run }) => run.id),
        at,
        SHUT_DOWN,
      );
    },
    resume: async () => {
      if (wiping !== undefined) await wiping;
      if (stopping) return;
      const at = now();
      const since = wipes;

      await into.beat(
        unfinished().map(({ run }) => run.id),
        at,
      );
      const claimed = await into.claimInterrupted({
        at,
        staleBefore: at - QUIET_FOR_MS,
        since: at - RESUMES_WITHIN_MS,
        why: STOPPED_ANSWERING,
        holding: [...held.values()].map(({ run }) => run.id),
      });

      for (const { username, instanceUrl, year, failure } of claimed) {
        if (failure === STOPPED_ANSWERING) meters.gathered('stopped');
        if (held.has(keyOf({ username, year })) || stopping || since !== wipes) continue;
        await queued({ username, instanceUrl, year: Number(year) }).catch((cause: unknown) =>
          theStoreHealth.failed(cause),
        );
      }
    },
  };
};

let queue: RunQueue | undefined;

export const theRunQueue = async (): Promise<RunQueue | undefined> => {
  const account = await theServiceAccount();

  if ('withheld' in account) return undefined;
  queue ??= aRunQueue(account.transport, theStore(), runsAtOnce());
  return queue;
};

/** Cloud Run starts a new revision's instance before it stops the old one, which records its runs as stopped then. */
export const runsResumed = async (): Promise<void> => {
  await theRunQueue()
    .then((running) => running?.resume())
    .catch((cause: unknown) => theStoreHealth.failed(cause));
  setTimeout(runsResumed, RESUMES_EVERY_MS).unref();
};

export const runsStopped = async (): Promise<void> => {
  await queue?.stop().catch((cause: unknown) => theStoreHealth.failed(cause));
};
