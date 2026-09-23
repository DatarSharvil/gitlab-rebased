import { UNSCOPED } from '~/cli/census';
import { type GitLabTransport, httpTransport } from '~/cli/client';
import { gather } from '~/cli/gather';
import { loggableRef } from '~/cli/publishability/loggable_ref';
import { PUBLISHED_FILES } from '~/cli/published_files';
import type { Logger } from '~/cli/run/logger';
import { ApiRequestError } from '~/cli/run/request_failure';
import type { Sink } from '~/cli/run/sink';
import { type Application, type Authorisation, failureIn } from '../authorising/authorisation';
import type { Arrival, Run, Shelf, Whose } from './shelf';

/** What a gather stops with, where the lifetime the instance issued ran out while it was still going. */
export const RAN_OUT = 'The authorisation ran out before the gather finished';

const ranOut = (): ApiRequestError => new ApiRequestError(RAN_OUT, { status: 401 });

export const readingAs = (
  application: Application,
  authorisation: Authorisation,
  now: () => number = Date.now,
): GitLabTransport => {
  const sending = httpTransport(authorisation.accessToken, application.instanceUrl, 'bearer');
  const stillOne = <T>(send: () => Promise<T>): Promise<T> =>
    now() < authorisation.expiresAt ? send() : Promise.reject(ranOut());

  return {
    gql: (query, variables, signal) => stillOne(() => sending.gql(query, variables, signal)),
    rest: (url, signal, auth) => stillOne(() => sending.rest(url, signal, auth)),
  };
};

export interface Tally {
  readonly label: string;
  readonly count: number;
}

const BEFORE_A_CAPITAL = /(?=[A-Z])/;

export const figuresIn = (records: unknown): Tally[] => {
  if (records === null || typeof records !== 'object') return [];

  return Object.entries(records).flatMap(([field, held]) =>
    Array.isArray(held) ? [{ label: field.split(BEFORE_A_CAPITAL).join(' ').toLowerCase(), count: held.length }] : [],
  );
};

export const firstFigureMs = (run: Run): number | undefined =>
  run.arrivals.find((arrival) => figuresIn(arrival.records).length > 0)?.afterMs;

/** How many record sets a whole report is, which is what a run in progress is counted against. */
export const EVERY_SET = PUBLISHED_FILES.length;

export const stillToCome = (run: Run): string[] => {
  const arrived = new Set(run.arrivals.map((arrival) => arrival.name));

  return PUBLISHED_FILES.filter((file) => !arrived.has(file));
};

/** `assigned_merge_requests` → `Assigned merge requests`. */
export const titleOf = (name: string): string => {
  const words = name.replaceAll('_', ' ');

  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};

const MS = 1000;

/** A first figure is seconds and a whole run is minutes, so one decimal reads for both. */
export const seconds = (ms: number): string => `${(ms / MS).toFixed(1)}s`;

const narrating = (prefix = ''): Logger => {
  const say = (message: string): void => {
    console.info(`${prefix}${message}`);
  };

  return {
    info: say,
    success: say,
    warning: say,
    safe: say,
    ref: (value) => loggableRef(value, 'owner'),
    error: (message) => {
      console.error(`${prefix}${message}`);
    },
    prefixed: (under) => narrating(`${prefix}${under} `),
  };
};

/** A cause chain long enough for any wrapping here, and short enough that one pointing at itself ends. */
const MOST_CAUSES = 10;

export const whyItStopped = (cause: unknown): string => {
  let deepest = cause;

  for (let depth = 0; depth < MOST_CAUSES && deepest instanceof Error && deepest.cause !== undefined; depth++) {
    deepest = deepest.cause;
  }

  return failureIn(deepest);
};

export const gatherInBrowser = async (
  of: Whose,
  through: GitLabTransport,
  onto: Shelf,
  filling: (run: Run) => void,
  now: () => number = Date.now,
): Promise<Run> => {
  const startedAt = now();
  const arrivals: Arrival[] = [];
  let run: Run = { ...of, startedAt, arrivals: [] };

  const put = async (next: Run): Promise<void> => {
    run = next;
    // Kept before it is shown: what the page says has arrived is what a reload would find.
    await onto.put(next);
    filling(next);
  };

  await put(run);

  const sink: Sink = {
    write: async (name, records) => {
      arrivals.push({ name, records, afterMs: now() - startedAt });
      await put({ ...run, arrivals: [...arrivals] });
    },
  };

  const ended = async (why: Pick<Run, 'failure'>): Promise<void> => {
    run = { ...run, endedMs: now() - startedAt, ...why };
    filling(run);
    await onto.put(run);
  };

  try {
    await gather({
      transport: through,
      config: { instanceUrl: of.instanceUrl, username: of.username, year: of.year, publicOnly: false },
      sink,
      logger: narrating(),
      // A browser has no async context, so every request is charged to nobody rather than to a guess.
      scope: UNSCOPED,
    });
    await ended({ failure: undefined });
  } catch (cause) {
    await ended({ failure: whyItStopped(cause) });
  }

  return run;
};
