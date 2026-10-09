import { asyncLocalScope } from '~/cli/async_scope';
import { type CallScope, RequestCensus, UNATTRIBUTED } from '~/cli/census';
import { type GitLabTransport, isRetryable, type TokenAuth } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { gather, type RunCost } from '~/cli/gather';
import { NO_GRAPH, THE_GRAPH, WITHOUT_THE_GRAPH } from '~/cli/published_files';
import { type Sink, toMemory } from '~/cli/run/sink';
import { whyItStopped } from '../gather/gathering';
import type { StoppedWhile } from '../logging/events';
import { theStoreHealth } from '../logging/health';
import { failureOf, log, SAYS_NOTHING } from '../logging/serviceLog';
import { type Meters, theMeters } from '../metrics/meters';
import { savedSet, storedGraph, storedReport } from '../serving/provenance';
import { publicReport } from '../serving/publicReport';
import { pagesOf, readReport, save } from '../serving/reports';
import type { ServiceAccount } from '../serving/serviceAccount';
import type { GatherRun, Store } from '../serving/store';
import { accountIn } from '../serving/viewing';

export interface Ran {
  readonly run: GatherRun;
  readonly cost?: RunCost;
}

/** Node's async context has left the processor a failure came from by the time the failure is caught. */
const noticing = (
  scope: CallScope,
  meters: Meters,
  dropped: () => boolean,
): { readonly scope: CallScope; readonly failedIn: () => string | undefined } => {
  let failedIn: string | undefined;

  return {
    scope: {
      run: (processor, work) =>
        scope.run(processor, work).catch((cause: unknown) => {
          failedIn ??= processor;
          if (!dropped()) meters.failedIn(processor);
          throw cause;
        }),
      current: () => scope.current(),
    },
    failedIn: () => failedIn,
  };
};

const countingRetries = (transport: GitLabTransport, scope: CallScope, meters: Meters): GitLabTransport => {
  const retrying = new Set<string>();

  const sending = async <T>(request: string, send: () => Promise<T>): Promise<T> => {
    if (retrying.delete(request)) meters.resent(scope.current() ?? UNATTRIBUTED);
    try {
      return await send();
    } catch (cause) {
      if (isRetryable(cause)) retrying.add(request);
      throw cause;
    }
  };

  return {
    gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> =>
      sending(`${query}${JSON.stringify(variables)}`, () => transport.gql<T>(query, variables, signal)),
    rest: <T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T> =>
      sending(url, () => transport.rest<T>(url, signal, auth)),
  };
};

const MS = 1000;

const SETS_LAST_MS = 86_400_000;

export type RunOf = Pick<ETLConfig, 'username' | 'instanceUrl' | 'year'> & { readonly graph?: true };

export const NO_REPORT_TO_GRAPH = 'The store holds no report of this year to gather a graph of';

export const REPORT_REPLACED = 'The year was gathered again while its graph was';

export const aRun = (of: RunOf, at: number): GatherRun => ({
  id: crypto.randomUUID(),
  username: of.username,
  year: String(of.year),
  instanceUrl: of.instanceUrl,
  startedAt: new Date(at).toISOString(),
  sets: 0,
  ...(of.graph && { graph: true }),
});

export const gatherOnServer = async (
  of: RunOf,
  through: GitLabTransport,
  into: Store,
  now: () => number = Date.now,
  meters: Meters = theMeters,
  queued?: GatherRun,
  dropped: () => boolean = () => false,
): Promise<Ran> => {
  const collected = toMemory();
  const started = now();
  const { scope, failedIn } = noticing(asyncLocalScope(), meters, dropped);
  const census = new RequestCensus(scope);
  let run = queued ?? aRun(of, started);
  let stage: StoppedWhile = 'gathering';

  const keep = async (next: GatherRun): Promise<GatherRun> => {
    run = next;
    await into.keep(next);
    return next;
  };

  const ended = async (at: number, over: Partial<GatherRun>, cause?: unknown): Promise<GatherRun> => {
    const kept = await keep({ ...run, ...over, endedAt: new Date(at).toISOString() });
    const outcome = dropped() ? 'dropped' : kept.failure === undefined ? 'stored' : 'stopped';

    meters.gathered(outcome);
    for (const { processor, requests } of census.byProcessor()) meters.requested(processor, requests);

    log.write('Gather ended', {
      run_id: kept.id,
      outcome,
      failed_in: failedIn(),
      ...(outcome === 'stopped' && { stopped_while: stage, ...failureOf(cause) }),
      sets: kept.sets,
      requests: census.total,
      elapsed_s: (at - started) / MS,
    });
    return kept;
  };

  const sink: Sink = {
    write: async (name, records) => {
      await collected.write(name, records);
      await keep({ ...run, sets: run.sets + 1 });
    },
  };

  const held = of.graph ? new Map<string, unknown>() : await into.setsOf(of.username, run.year, started);

  for (const [set, records] of held) await collected.write(set, records);
  await keep({ ...run, sets: WITHOUT_THE_GRAPH.filter((set) => held.has(set)).length });

  try {
    const stored = of.graph ? await into.find(of.username, run.year) : undefined;

    if (of.graph && stored === undefined) throw new Error(NO_REPORT_TO_GRAPH);
    const read = stored && (await readReport(stored));
    const graphing = read && new Map(WITHOUT_THE_GRAPH.map((set) => [set, read.report[set]]));

    for (const [set, records] of graphing ?? []) await collected.write(set, records);
    const cost = await gather({
      transport: census.counting(countingRetries(through, scope, meters)),
      config: { ...of, publicOnly: true },
      sink,
      logger: SAYS_NOTHING,
      scope,
      resuming: {
        held: graphing ?? held,
        finished: async (set, records) => {
          if (!of.graph) await into.saveSet(savedSet({ username: of.username, year: run.year }, set, records, started + SETS_LAST_MS)); // biome-ignore format: one save a line
        },
      },
      gathering: of.graph ? [THE_GRAPH] : WITHOUT_THE_GRAPH,
    });
    if (!of.graph) await collected.write(THE_GRAPH, NO_GRAPH);
    stage = 'building the report';
    const { [THE_GRAPH]: graph, ...report } = publicReport(collected.report(), 'a server run');
    const account = accountIn(report.user_info.id);
    const at = now();

    if (account === undefined) throw new Error('The instance named the subject by no account number');
    stage = 'saving the report';
    if (stored !== undefined) {
      const saved = storedGraph(account, run.year, stored.provenance.gatheredAt, new Date(at), graph);
      const pages = await pagesOf({ ...stored, graph: saved }, `a graph of ${run.year} to store`);

      if (!(await into.saveGraph(saved, pages))) throw new Error(REPORT_REPLACED);
    } else {
      const row = storedReport(report, { instanceUrl: of.instanceUrl, account, year: run.year, at: new Date(at) });

      await save(into, row);
      await into.dropSets(of.username, run.year).catch((cause: unknown) => theStoreHealth.failed(cause));
    }

    return { run: await ended(at, {}), cost };
  } catch (cause) {
    return { run: await ended(now(), { failure: whyItStopped(cause) }, cause) };
  }
};

export const gatherAsAsked = async (
  asked: Pick<ETLConfig, 'username' | 'year'>,
  account: ServiceAccount,
  opening: () => Store,
): Promise<Ran> => {
  if ('withheld' in account) throw new Error(`The service account is withheld: ${account.withheld}`);

  const into = opening();

  return gatherOnServer({ ...asked, instanceUrl: account.instanceUrl }, account.transport, into).finally(() =>
    into.close(),
  );
};
