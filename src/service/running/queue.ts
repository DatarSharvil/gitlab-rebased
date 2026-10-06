import type { GitLabTransport } from '~/cli/client';
import { EVERY_SET } from '../gather/gathering';
import { theStoreHealth } from '../logging/health';
import { theMeters } from '../metrics/meters';
import { theServiceAccount } from '../serving/serviceAccount';
import { type GatherRun, type Store, theStore } from '../serving/store';
import { aRun, gatherOnServer, type RunOf } from './gathering';

const AT_ONCE = 'REBASED_SERVER_RUNS_AT_ONCE';

const DEFAULT_AT_ONCE = 10;

export type RunState =
  | { readonly state: 'queued'; readonly position: number }
  | { readonly state: 'running'; readonly sets: number; readonly of: number }
  | { readonly state: 'stored'; readonly at: string }
  | { readonly state: 'stopped' };

export interface RunQueue {
  ask(of: RunOf, by: string): Promise<RunState>;
  stateOf(by: string): RunState | undefined;
}

interface Held {
  readonly of: RunOf;
  run: GatherRun;
}

const SESSIONS_LAST_AT_MOST_MS = 86_400_000;

export const runsAtOnce = (env: Record<string, string | undefined> = process.env): number => {
  const set = Number(env[AT_ONCE]);

  return Number.isInteger(set) && set > 0 ? set : DEFAULT_AT_ONCE;
};

export const aRunQueue = (
  through: GitLabTransport,
  into: Store,
  atOnce: number,
  now: () => number = Date.now,
): RunQueue => {
  const held = new Map<string, Held>();
  const waiting: Held[] = [];
  let running = 0;

  const start = (each: Held): void => {
    const watched: Store = {
      ...into,
      keep: async (run) => {
        each.run = run;
        await into.keep(run);
      },
    };

    running += 1;
    gatherOnServer(each.of, through, watched, now, theMeters, each.run)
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
    while (running < atOnce) {
      const next = waiting.shift();

      if (next === undefined) return;
      start(next);
    }
  };

  const stateIn = (each: Held): RunState => {
    const { run } = each;

    if (waiting.includes(each)) return { state: 'queued', position: waiting.indexOf(each) + 1 };
    if (run.endedAt === undefined) return { state: 'running', sets: run.sets, of: EVERY_SET };
    return run.failure === undefined ? { state: 'stored', at: `/${run.username}/${run.year}` } : { state: 'stopped' };
  };

  return {
    ask: async (of, by) => {
      const going = held.get(by);

      if (going !== undefined && going.run.endedAt === undefined) return stateIn(going);
      for (const [who, { run }] of held) {
        if (run.endedAt !== undefined && now() - Date.parse(run.endedAt) > SESSIONS_LAST_AT_MOST_MS) held.delete(who);
      }

      const each: Held = { of, run: aRun(of, now()) };

      await into.keep(each.run);
      held.set(by, each);
      waiting.push(each);
      startWhatFits();
      return stateIn(each);
    },
    stateOf: (by) => {
      const each = held.get(by);

      return each === undefined ? undefined : stateIn(each);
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
