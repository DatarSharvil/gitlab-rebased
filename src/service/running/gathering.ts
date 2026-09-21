import { asyncLocalScope } from '~/cli/async_scope';
import type { GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { gather, type RunCost } from '~/cli/gather';
import type { Logger } from '~/cli/run/logger';
import { type Sink, toMemory } from '~/cli/run/sink';
import { whyItStopped } from '../gather/gathering';
import type { GatherRun, Provenance, Store } from '../serving/store';

const SAYS_NOTHING: Logger = {
  info: () => undefined,
  success: () => undefined,
  warning: () => undefined,
  error: () => undefined,
  safe: () => undefined,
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
    const endedAt = new Date(now()).toISOString();
    const provenance: Provenance = {
      instanceUrl: of.instanceUrl,
      gatheredAt: endedAt,
      tokenOwner: report.run_capabilities.privateWork ? 'subject' : 'other',
    };

    await into.save({
      subjectId: report.user_info.id,
      username: report.user_info.username,
      year: run.year,
      provenance,
      report,
    });

    return { run: await keep({ ...run, endedAt }), cost };
  } catch (cause) {
    return { run: await keep({ ...run, endedAt: new Date(now()).toISOString(), failure: whyItStopped(cause) }) };
  }
};
