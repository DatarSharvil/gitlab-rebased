import { asyncLocalScope } from '~/cli/async_scope';
import { type CallScope, RequestCensus, UNATTRIBUTED } from '~/cli/census';
import { around, type GitLabTransport, isRetryable } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { gather, type RunCost } from '~/cli/gather';
import { fromReport, readPublishedData } from '~/cli/published_data';
import { PUBLISHED_FILES } from '~/cli/published_files';
import type { Pause } from '~/cli/rate_limit';
import { type Sink, toMemory } from '~/cli/run/sink';
import { whyItStopped } from '../gather/gathering';
import type { StoppedWhile } from '../logging/events';
import { failureOf, log, SAYS_NOTHING } from '../logging/serviceLog';
import { type Meters, theMeters } from '../metrics/meters';
import { type PublicReport, publicReport, refusingPrivateWork } from '../serving/publicReport';
import type { GatherRun, SavedSet } from '../serving/store';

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
      run: async (processor, work) => {
        const from = performance.now();

        try {
          return await scope.run(processor, work);
        } catch (cause) {
          failedIn ??= processor;
          if (!dropped()) meters.failedIn(processor);
          throw cause;
        } finally {
          meters.took(processor, (performance.now() - from) / MS);
        }
      },
      current: () => scope.current(),
    },
    failedIn: () => failedIn,
  };
};

const countingRetries = (transport: GitLabTransport, scope: CallScope, meters: Meters): GitLabTransport => {
  const retrying = new Set<string>();

  return around(transport, async (send, signal, request) => {
    const asked = 'rest' in request ? request.rest : JSON.stringify(request);

    if (retrying.delete(asked)) meters.resent(scope.current() ?? UNATTRIBUTED);
    try {
      return await send(signal);
    } catch (cause) {
      if (isRetryable(cause)) retrying.add(asked);
      throw cause;
    }
  });
};

const MS = 1000;

const SETS_LAST_MS = 86_400_000;

export type RunOf = Pick<ETLConfig, 'username' | 'instanceUrl' | 'year'>;

export const savedSet = (
  of: Pick<SavedSet, 'username' | 'year'>,
  set: string,
  records: unknown,
  until: number,
): SavedSet => ({ ...of, set, records: refusingPrivateWork({ [set]: records }, 'a record set')[set], until });

export const aRun = (of: RunOf, at: number): GatherRun => ({
  id: crypto.randomUUID(),
  username: of.username,
  year: String(of.year),
  instanceUrl: of.instanceUrl,
  startedAt: new Date(at).toISOString(),
  sets: 0,
});

export interface RunHandle {
  readonly queued?: GatherRun;
  readonly pause?: Pause;
  readonly dropped?: () => boolean;
  heldSets(run: GatherRun, at: number): Promise<Map<string, unknown>>;
  started(run: GatherRun): Promise<void>;
  setArrived(run: GatherRun): Promise<void>;
  setFinished(saved: SavedSet): Promise<void>;
  stored(run: GatherRun, report: PublicReport, gatheredAt: string): Promise<void>;
  ended(run: GatherRun): Promise<void>;
}

export const gatherOnServer = async (
  of: RunOf,
  through: GitLabTransport,
  handle: RunHandle,
  now: () => number = Date.now,
  meters: Meters = theMeters,
): Promise<Ran> => {
  const collected = toMemory();
  const started = now();
  const dropped = (): boolean => handle.dropped?.() ?? false;
  const { scope, failedIn } = noticing(asyncLocalScope(), meters, dropped);
  const census = new RequestCensus(scope);
  let run = handle.queued ?? aRun(of, started);
  let stage: StoppedWhile = 'gathering';

  const keep = async (next: GatherRun, as: 'started' | 'setArrived' | 'ended'): Promise<GatherRun> => {
    run = next;
    await handle[as](next);
    return next;
  };

  const ended = async (at: number, over: Partial<GatherRun>, cause?: unknown): Promise<GatherRun> => {
    const kept = await keep({ ...run, ...over, endedAt: new Date(at).toISOString() }, 'ended');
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
      await keep({ ...run, sets: run.sets + 1 }, 'setArrived');
    },
  };

  try {
    const held = await handle.heldSets(run, started);

    for (const [set, records] of held) await collected.write(set, records);
    await keep({ ...run, sets: PUBLISHED_FILES.filter((set) => held.has(set)).length }, 'started');

    const cost = await gather({
      transport: countingRetries(through, scope, meters),
      pause: handle.pause,
      paced: (ms) => meters.paced(scope.current() ?? UNATTRIBUTED, ms / MS),
      census,
      config: { ...of, publicOnly: true },
      sink,
      logger: SAYS_NOTHING,
      scope,
      resuming: {
        held,
        finished: (set, records) =>
          handle.setFinished(savedSet({ username: of.username, year: run.year }, set, records, started + SETS_LAST_MS)),
      },
    });
    stage = 'building the report';
    const report = publicReport(
      await readPublishedData(fromReport(collected.report(), 'a server run')),
      'a server run',
    );
    const at = now();

    stage = 'saving the report';
    await handle.stored(run, report, new Date(at).toISOString());

    return { run: await ended(at, {}), cost };
  } catch (cause) {
    return { run: await ended(now(), { failure: whyItStopped(cause) }, cause) };
  }
};
