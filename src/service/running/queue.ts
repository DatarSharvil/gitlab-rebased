import { around, type GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { aPause, type Pause } from '~/cli/rate_limit';
import { ApiRequestError } from '~/cli/run/request_failure';
import type { StopReason } from '~/shared/gatherEndings';
import { usernameKey } from '~/shared/usernames';
import { EVERY_SET } from '../gather/gathering';
import { theStoreHealth } from '../logging/health';
import { type Meters, theMeters } from '../metrics/meters';
import { FIRST_YEAR } from '../serving/firstYear';
import { reportsIn } from '../serving/reports';
import { type ServiceAccount, theServiceAccount } from '../serving/serviceAccount';
import { type GatherRun, type Store, theStore, type Wiped } from '../serving/store';
import { aRun, gatherOnServer, type Ran, type RunHandle, type RunOf } from './gathering';

const AT_ONCE = 'REBASED_SERVER_RUNS_AT_ONCE';

const DEFAULT_AT_ONCE = 3;

export type RunState =
  | { readonly state: 'queued'; readonly position: number; readonly of: number }
  | { readonly state: 'running'; readonly sets: number; readonly of: number }
  | { readonly state: 'waiting'; readonly until: string; readonly sets: number; readonly of: number }
  | { readonly state: 'stored'; readonly at: string; readonly of: number }
  | { readonly state: 'stopped' };

export interface RunQueue {
  ask(
    of: RunOf,
    by?: string,
    subjectId?: string,
  ): Promise<RunState | { readonly state: 'cooling'; readonly until: number }>;
  stateOf(by: string): RunState | undefined;
  drop(of: Pick<RunOf, 'username' | 'year'>, whileHeld?: () => Promise<void>): Promise<void>;
  callOff(runs: readonly Pick<RunOf, 'username' | 'year'>[]): Promise<number>;
  wipe(): Promise<{ readonly wiped: Wiped; readonly dropped: number }>;
  stop(): Promise<void>;
  resume(): Promise<void>;
}

interface Held {
  readonly of: RunOf;
  run: GatherRun;
  dropped: boolean;
  readonly abandoned: AbortController;
  started: boolean;
  readonly writing: Set<Promise<void>>;
}

const DROPPED = 'The year was taken down';

const NEITHER_RETRIED_NOR_REDACTED = 410;

const SESSIONS_LAST_AT_MOST_MS = 86_400_000;

const COOLDOWN_MS = 600_000;

const RESUMES_EVERY_MS = 60_000;

const QUIET_FOR_MS = 3 * RESUMES_EVERY_MS;

const RESUMES_WITHIN_MS = 86_400_000;

interface Keyed {
  readonly username: string;
  readonly year: string | number;
}

const keyOf = ({ username, year }: Keyed): string => `${usernameKey(username)}/${year}`;

export const runsAtOnce = (env: Record<string, string | undefined> = process.env): number => {
  const set = Number(env[AT_ONCE]);

  return Number.isInteger(set) && set > 0 ? set : DEFAULT_AT_ONCE;
};

const straightTo = (into: Store): RunHandle => {
  const reports = reportsIn(into);

  return {
    heldSets: ({ username, year }, at) => into.setsOf(username, year, at),
    started: (run) => into.keep(run),
    setArrived: (run) => into.keep(run),
    setFinished: (saved) => into.saveSet(saved),
    stored: async ({ username, year, instanceUrl, askedBy }, report, gatheredAt) => {
      await reports.save(report, year, { instanceUrl, gatheredAt }, askedBy === undefined ? 'unrevealed' : 'revealed');
      await into.dropSets(username, year).catch((cause: unknown) => theStoreHealth.failed(cause));
      if (askedBy !== undefined) await into.came(askedBy, 'published', Date.parse(gatheredAt));
    },
    ended: (run) => into.keep(run),
  };
};

export const gatherAsAsked = async (
  asked: Pick<ETLConfig, 'username' | 'year'>,
  account: ServiceAccount,
  opening: () => Store,
): Promise<Ran> => {
  if ('withheld' in account) throw new Error(`The service account is withheld: ${account.withheld}`);
  if (asked.year < FIRST_YEAR) throw new Error(`Gather a year from ${FIRST_YEAR} on.`);

  const into = opening();

  return gatherOnServer({ ...asked, instanceUrl: account.instanceUrl }, account.transport, {
    ...straightTo(into),
    pause: account.pause,
  }).finally(() => into.close());
};

export const aRunQueue = (
  instance: GitLabTransport,
  into: Store,
  atOnce: number,
  now: () => number = Date.now,
  meters: Meters = theMeters,
  pause: Pause = aPause(),
): RunQueue => {
  const held = new Map<string, Held>();
  const askedFor = new Map<string, string>();
  const waiting = { own: [] as Held[], operators: [] as Held[] };
  const dropping = new Map<string, Promise<unknown>>();
  let wiping: Promise<unknown> | undefined;
  let wipes = 0;
  let running = 0;
  let stopping = false;
  const straight = straightTo(into);

  const written = (each: Held, write: () => Promise<void>): Promise<void> => {
    if (each.dropped) return Promise.resolve();
    const going = write();

    each.writing.add(going);
    return going.finally(() => each.writing.delete(going));
  };

  const start = (each: Held): void => {
    const unlessStopping =
      <Args extends unknown[]>(write: (...args: Args) => Promise<void>) =>
      (...args: Args): Promise<void> =>
        written(each, async () => {
          if (!stopping) await write(...args);
        });
    const asAsked = (run: GatherRun): GatherRun => ({ ...run, askedBy: each.run.askedBy });
    const keep = unlessStopping(async (run: GatherRun) => {
      each.run = asAsked(run);
      await into.keep(each.run);
    });
    const handle: RunHandle = {
      ...straight,
      queued: each.run,
      pause: {
        through: (transport, observing) =>
          pause.through(transport, { ...observing, abandoned: each.abandoned.signal, limited: () => meters.limited() }),
        until: pause.until,
      },
      dropped: () => each.dropped,
      started: keep,
      setArrived: keep,
      setFinished: (saved) => written(each, () => straight.setFinished(saved)),
      stored: unlessStopping(async (run, report, gatheredAt) => {
        const asker = each.run.askedBy;

        await straight.stored(asAsked(run), report, gatheredAt);
        const joined = each.run.askedBy;

        if (asker === undefined && joined !== undefined && (await into.reveal({ subjectId: joined, year: run.year }))) {
          await into.came(joined, 'published', Date.parse(gatheredAt));
        }
      }),
      ended: keep,
    };
    const unlessDropped = around(instance, (send, signal) =>
      each.dropped
        ? Promise.reject(new ApiRequestError(DROPPED, { status: NEITHER_RETRIED_NOR_REDACTED }))
        : send(signal),
    );

    running += 1;
    each.started = true;
    gatherOnServer(each.of, unlessDropped, handle, now, meters)
      .catch((cause: unknown) => {
        each.run = { ...each.run, endedAt: new Date(now()).toISOString(), failure: 'store' };
        theStoreHealth.failed(cause);
      })
      .finally(() => {
        running -= 1;
        startWhatFits();
      });
  };

  const laneOf = ({ run }: Held): Held[] => (run.askedBy === undefined ? waiting.operators : waiting.own);

  const unqueued = (each: Held): boolean => {
    const lane = laneOf(each);
    const at = lane.indexOf(each);

    if (at >= 0) lane.splice(at, 1);
    return at >= 0;
  };

  const counted = (): void => meters.queued(waiting.own.length + waiting.operators.length, running);

  const startWhatFits = (): void => {
    while (running < atOnce && !stopping) {
      const next = waiting.own.shift() ?? waiting.operators.shift();

      if (next === undefined) break;
      start(next);
    }
    counted();
  };

  const queued = async (of: RunOf, askedBy?: string): Promise<Held> => {
    const each: Held = {
      of,
      run: { ...aRun(of, now()), askedBy },
      dropped: false,
      abandoned: new AbortController(),
      started: false,
      writing: new Set(),
    };

    held.set(keyOf(of), each);
    await written(each, () => into.keep(each.run)).catch((cause: unknown) => {
      held.delete(keyOf(of));
      throw cause;
    });
    if (each.dropped) return each;
    laneOf(each).push(each);
    startWhatFits();
    await into.beat([each.run.id], now()).catch((cause: unknown) => theStoreHealth.failed(cause));
    return each;
  };

  const dropFrom = (each: Held, why: StopReason): void => {
    if (!each.started && each.run.endedAt === undefined) meters.gathered({ where: 'server', outcome: 'dropped' });
    each.dropped = true;
    each.abandoned.abort();
    each.run = { ...each.run, endedAt: each.run.endedAt ?? new Date(now()).toISOString(), failure: why };
    unqueued(each);
    counted();
  };

  const unfinished = (): Held[] => [...held.values()].filter(({ run }) => run.endedAt === undefined);

  const ago = (at: string | undefined): number => (at === undefined ? 0 : now() - Date.parse(at));

  const stateIn = (each: Held): RunState => {
    const { run } = each;

    if (each.dropped) return { state: 'stopped' };
    const position = laneOf(each).indexOf(each) + 1;

    if (position > 0) {
      const ahead = laneOf(each) === waiting.own ? 0 : waiting.own.length;

      return { state: 'queued', position: ahead + position, of: EVERY_SET };
    }
    if (run.endedAt === undefined) {
      const until = pause.until();

      return until === undefined
        ? { state: 'running', sets: run.sets, of: EVERY_SET }
        : { state: 'waiting', until: new Date(until).toISOString(), sets: run.sets, of: EVERY_SET };
    }
    if (run.failure !== undefined) return { state: 'stopped' };
    return { state: 'stored', at: `/${run.username}/${run.year}`, of: EVERY_SET };
  };

  return {
    ask: async (of, by, subjectId) => {
      const key = keyOf(of);

      if (wiping !== undefined) await wiping;
      if (dropping.has(key)) await dropping.get(key);
      if (stopping) return { state: 'stopped' };
      if (subjectId !== undefined && (await into.reveal({ subjectId, year: String(of.year) }))) {
        await into.came(subjectId, 'published', now());
        return { state: 'stored', at: `/${of.username}/${of.year}`, of: EVERY_SET };
      }
      const { endedAt, failure } = held.get(key)?.run ?? {};

      if (endedAt !== undefined && failure === undefined && ago(endedAt) < COOLDOWN_MS) {
        return { state: 'cooling', until: Date.parse(endedAt) + COOLDOWN_MS };
      }
      for (const [at, { run }] of held) if (ago(run.endedAt) > SESSIONS_LAST_AT_MOST_MS) held.delete(at);
      for (const [who, at] of askedFor) if (!held.has(at)) askedFor.delete(who);
      if (by !== undefined) askedFor.set(by, key);

      const going = held.get(key);

      if (going === undefined || going.run.endedAt !== undefined) return stateIn(await queued(of, subjectId));
      if (going.run.askedBy === undefined && subjectId !== undefined) {
        const queuedStill = unqueued(going);

        going.run = { ...going.run, askedBy: subjectId };
        if (queuedStill) waiting.own.push(going);
        await written(going, () => into.keep(going.run));
      }
      return stateIn(going);
    },
    stateOf: (by) => {
      const each = held.get(askedFor.get(by) ?? '');

      return each === undefined ? undefined : stateIn(each);
    },
    drop: async (of, whileHeld = async () => undefined) => {
      const key = keyOf(of);
      const each = held.get(key);
      const going = (async () => {
        if (each !== undefined && !each.dropped) dropFrom(each, 'taken down');
        await Promise.allSettled([...(each?.writing ?? [])]);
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
    callOff: async (runs) => {
      const calledOff = [...new Set(runs.map((of) => held.get(keyOf(of))))].filter(
        (each): each is Held =>
          each !== undefined && !each.started && each.run.endedAt === undefined && each.run.askedBy === undefined,
      );

      for (const each of calledOff) dropFrom(each, 'called off');
      await Promise.all(
        calledOff.map(async (each) => {
          await Promise.allSettled([...each.writing]);
          await into.keep(each.run);
        }),
      );
      return calledOff.length;
    },
    wipe: async () => {
      const every = [...held.values()];
      const dropped = unfinished().length;

      wipes += 1;
      for (const each of every) if (!each.dropped) dropFrom(each, 'wiped');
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
      waiting.own.length = 0;
      waiting.operators.length = 0;
      const at = now();
      const stopped = unfinished();

      for (const each of stopped) {
        each.run = { ...each.run, endedAt: new Date(at).toISOString(), failure: 'shut down' };
        meters.gathered({ where: 'server', outcome: 'stopped', reason: 'shut down' });
      }
      await into.interrupt(
        stopped.map(({ run }) => run.id),
        at,
        'shut down',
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
        why: 'stopped answering',
        holding: [...held.values()].map(({ run }) => run.id),
      });

      for (const { username, instanceUrl, year, failure, askedBy } of claimed) {
        if (failure === 'stopped answering') meters.gathered({ where: 'server', outcome: 'stopped', reason: failure });
        if (held.has(keyOf({ username, year })) || stopping || since !== wipes) continue;
        await queued({ username, instanceUrl, year: Number(year) }, askedBy).catch((cause: unknown) =>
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
  queue ??= aRunQueue(account.transport, theStore(), runsAtOnce(), Date.now, theMeters, account.pause);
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
