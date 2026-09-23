import { asyncLocalScope } from '~/cli/async_scope';
import type { GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { gather, type RunCost } from '~/cli/gather';
import { loggableRef } from '~/cli/publishability/loggable_ref';
import type { Logger } from '~/cli/run/logger';
import { type Sink, toMemory } from '~/cli/run/sink';
import { EVERY_SET, whyItStopped } from '../gather/gathering';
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

export const gatherOnServer = async (
  of: Omit<ETLConfig, 'token'>,
  through: GitLabTransport,
  into: Store,
  now: () => number = Date.now,
): Promise<Ran> => {
  const collected = toMemory();
  let run: GatherRun = {
    id: crypto.randomUUID(),
    username: of.username,
    year: String(of.year),
    instanceUrl: of.instanceUrl,
    startedAt: new Date(now()).toISOString(),
    sets: 0,
  };

  const keep = async (next: GatherRun): Promise<GatherRun> => {
    run = next;
    await into.keep(next);
    return next;
  };

  await keep(run);

  const sink: Sink = {
    write: async (name, records) => {
      await collected.write(name, records);
      await keep({ ...run, sets: run.sets + 1 });
    },
  };

  try {
    const cost = await gather({ transport: through, config: of, sink, logger: SAYS_NOTHING, scope: asyncLocalScope() });
    // Throws on a run a record set short, which is a run that failed rather than a report to store.
    const report = collected.report();
    const ended = new Date(now());

    await into.save(storedReport(report, { instanceUrl: of.instanceUrl, year: run.year, at: ended }));

    return { run: await keep({ ...run, endedAt: ended.toISOString() }), cost };
  } catch (cause) {
    return { run: await keep({ ...run, endedAt: new Date(now()).toISOString(), failure: whyItStopped(cause) }) };
  }
};

/** Absent where neither `GITLAB_TOKEN` nor `--token` named one, which is a refusal and not a public run. */
export interface Asked extends Omit<ETLConfig, 'token'> {
  readonly token?: string;
}

export interface Finished extends Ran {
  readonly cost: RunCost;
}

export const gatherAsAsked = async (
  asked: Asked,
  opening: () => Store,
  connecting: (token: string, instanceUrl: string) => GitLabTransport,
): Promise<Finished> => {
  /** Everything the run is told, which is everything but the token: it stops at the transport. */
  const { token, ...of } = asked;

  if (!token) throw new Error('No token to read the instance with: set GITLAB_TOKEN or pass --token.');

  const into = opening();
  const { run, cost } = await gatherOnServer(of, connecting(token, of.instanceUrl), into).finally(() => into.close());

  if (cost === undefined) {
    throw new Error(`Stopped after ${run.sets} of ${EVERY_SET} record sets. Run ${run.id} in the store says why.`);
  }
  return { run, cost };
};
