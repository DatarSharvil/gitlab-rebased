import { asyncLocalScope } from '~/cli/async_scope';
import { type CallScope, RequestCensus } from '~/cli/census';
import type { GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { gather, type RunCost } from '~/cli/gather';
import { loggableRef } from '~/cli/publishability/loggable_ref';
import type { Logger } from '~/cli/run/logger';
import { type Sink, toMemory } from '~/cli/run/sink';
import { whyItStopped } from '../gather/gathering';
import { log } from '../logging/serviceLog';
import { storedReport } from '../serving/provenance';
import type { GatherRun, Store } from '../serving/store';

const SAYS_NOTHING: Logger = {
  info: () => undefined,
  success: () => undefined,
  warning: () => undefined,
  error: () => undefined,
  safe: () => undefined,
  ref: (value) => loggableRef(value, 'other'),
  prefixed: () => SAYS_NOTHING,
};

export interface Ran {
  readonly run: GatherRun;
  /** What it cost, absent on a run that stopped: the census is what the core answers with at the end. */
  readonly cost?: RunCost;
}

/** Node's async context has left the processor a failure came from by the time the failure is caught. */
const noticing = (scope: CallScope): { readonly scope: CallScope; readonly failedIn: () => string | undefined } => {
  let failedIn: string | undefined;

  return {
    scope: {
      run: (processor, work) =>
        scope.run(processor, work).catch((cause: unknown) => {
          failedIn ??= processor;
          throw cause;
        }),
      current: () => scope.current(),
    },
    failedIn: () => failedIn,
  };
};

const MS = 1000;

export const gatherOnServer = async (
  of: Omit<ETLConfig, 'token'>,
  through: GitLabTransport,
  into: Store,
  now: () => number = Date.now,
): Promise<Ran> => {
  const collected = toMemory();
  const started = now();
  const { scope, failedIn } = noticing(asyncLocalScope());
  const census = new RequestCensus(scope);
  let run: GatherRun = {
    id: crypto.randomUUID(),
    username: of.username,
    year: String(of.year),
    instanceUrl: of.instanceUrl,
    startedAt: new Date(started).toISOString(),
    sets: 0,
  };

  const keep = async (next: GatherRun): Promise<GatherRun> => {
    run = next;
    await into.keep(next);
    return next;
  };

  const ended = async (at: number, over: Partial<GatherRun>): Promise<GatherRun> => {
    const kept = await keep({ ...run, ...over, endedAt: new Date(at).toISOString() });

    log.write('Gather ended', {
      run_id: kept.id,
      outcome: kept.failure === undefined ? 'stored' : 'stopped',
      failed_in: failedIn(),
      sets: kept.sets,
      requests: census.total,
      elapsed_s: (at - started) / MS,
    });
    return kept;
  };

  await keep(run);

  const sink: Sink = {
    write: async (name, records) => {
      await collected.write(name, records);
      await keep({ ...run, sets: run.sets + 1 });
    },
  };

  try {
    const cost = await gather({
      transport: census.counting(through),
      config: of,
      sink,
      logger: SAYS_NOTHING,
      scope,
    });
    // Throws on a run a record set short, which is a run that failed rather than a report to store.
    const report = collected.report();
    const at = now();

    await into.save(storedReport(report, { instanceUrl: of.instanceUrl, year: run.year, at: new Date(at) }));

    return { run: await ended(at, {}), cost };
  } catch (cause) {
    return { run: await ended(now(), { failure: whyItStopped(cause) }) };
  }
};

/** Absent where neither `GITLAB_TOKEN` nor `--token` named one, which is a refusal and not a public run. */
export interface Asked extends Omit<ETLConfig, 'token'> {
  readonly token?: string;
}

export const gatherAsAsked = async (
  asked: Asked,
  opening: () => Store,
  connecting: (token: string, instanceUrl: string) => GitLabTransport,
): Promise<Ran> => {
  /** Everything the run is told, which is everything but the token: it stops at the transport. */
  const { token, ...of } = asked;

  if (!token) throw new Error('No token to read the instance with: set GITLAB_TOKEN or pass --token.');

  const into = opening();

  return gatherOnServer(of, connecting(token, of.instanceUrl), into).finally(() => into.close());
};
