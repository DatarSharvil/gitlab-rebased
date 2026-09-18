import { asyncLocalScope } from '~/cli/async_scope';
import type { GitLabTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { gather, type RunCost } from '~/cli/gather';
import type { Logger } from '~/cli/logger';
import { type Sink, toMemory } from '~/cli/sink';
import { whyItStopped } from '../gather/gathering';
import type { GatherRun, Provenance, Store } from '../serving/store';

/**
 * What a server run narrates itself to, which is nothing: the CLI's logger withholds on a variable
 * that is false here, and a line at any level can name a project only the subject can see.
 * **Server run** in `CONTEXT.md` has why, and what an operator reads instead.
 */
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

/**
 * The run is kept as it goes rather than at the end. A run is minutes, and a row written only once
 * it was over would leave anything watching one nothing to read, and a run that stopped no record
 * that it was ever started.
 */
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

  const keep = (next: GatherRun): GatherRun => {
    run = next;
    into.keep(next);
    return next;
  };

  // Before the first request: a store that will not keep a run says so now rather than in five
  // minutes, when saying it means the run is gone.
  keep(run);

  const sink: Sink = {
    write: async (name, records) => {
      await collected.write(name, records);
      keep({ ...run, sets: run.sets + 1 });
    },
  };

  try {
    const cost = await gather({ transport: through, config: of, sink, logger: SAYS_NOTHING, scope: asyncLocalScope() });
    // Throws on a run a record set short, which is a run that failed rather than a report to store.
    const report = collected.report();
    const endedAt = new Date(now()).toISOString();
    const provenance: Provenance = {
      instanceUrl: of.instanceUrl,
      // When the last set arrived, which is the first moment the whole report existed. The store
      // orders rows by it to resolve a username two people have held.
      gatheredAt: endedAt,
      // Read off the report rather than off the flag that produced it, so a run and a report that
      // arrived over the wire are recorded as having held the same kind of token for the same reason.
      tokenOwner: report.run_capabilities.privateWork ? 'subject' : 'other',
    };

    // The report first: a run recorded as finished is one whose report is there to be served, and a
    // store that refused it is a run that failed.
    into.save({ subjectId: report.user_info.id, username: report.user_info.username, year: run.year, provenance, report }); // prettier-ignore

    return { run: keep({ ...run, endedAt }), cost };
  } catch (cause) {
    // The same reason a browser gather records, through the same reader of a cause chain: which
    // runtime ran it is not part of why it stopped.
    return { run: keep({ ...run, endedAt: new Date(now()).toISOString(), failure: whyItStopped(cause) }) };
  }
};
