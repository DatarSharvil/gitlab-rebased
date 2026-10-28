import { UNSCOPED } from '~/cli/census';
import { around, type GitLabTransport, httpTransport, timedOut } from '~/cli/client';
import { gather } from '~/cli/gather';
import { loggableRef } from '~/cli/publishability/loggable_ref';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { aPauseSaying, REQUESTS_PER_MINUTE } from '~/cli/rate_limit';
import type { Logger } from '~/cli/run/logger';
import { ApiRequestError, LimitTooLong } from '~/cli/run/request_failure';
import type { Sink } from '~/cli/run/sink';
import type { FailureReason, Told } from '~/shared/gatherEndings';
import type { Application, Authorisation } from '../authorising/authorisation';
import { type Gathering, REST } from '../surface/storyLights';
import { tellTheService } from './sending';
import type { Arrival, Run, Shelf, Whose } from './shelf';

export const RAN_OUT = 'The authorisation ran out before the gather finished';

export const readingAs = (
  application: Application,
  authorisation: Authorisation,
  now: () => number = Date.now,
): GitLabTransport =>
  around(httpTransport(authorisation.accessToken, application.instanceUrl, 'bearer'), (send, signal) =>
    now() < authorisation.expiresAt ? send(signal) : Promise.reject(new ApiRequestError(RAN_OUT, { status: 401 })),
  );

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

export const EVERY_SET = PUBLISHED_FILES.length;

export const setsIn = (run: Run): { name: string; tallies?: Tally[] }[] =>
  PUBLISHED_FILES.map((name) => {
    const arrival = run.arrivals.find((each) => each.name === name);

    return { name, tallies: arrival && figuresIn(arrival.records) };
  });

export const gatheringIn = (run: Run | undefined, going: boolean): Gathering => {
  if (going && run !== undefined) return { kind: 'sets', done: run.arrivals.length, of: EVERY_SET, held: false };
  if (run?.endedMs === undefined) return REST;
  return run.failure === undefined ? { kind: 'whole', of: EVERY_SET } : { kind: 'stopped' };
};

export const titleOf = (name: string): string => {
  const words = name.replaceAll('_', ' ');

  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};

const MS = 1000;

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

const MOST_CAUSES = 10;

const causesOf = (cause: unknown, depth = 0): unknown[] =>
  depth < MOST_CAUSES && cause instanceof Error && cause.cause !== undefined
    ? [cause, ...causesOf(cause.cause, depth + 1)]
    : [cause];

const statusOf = (cause: unknown): number => (cause instanceof ApiRequestError ? (cause.status ?? 0) : 0);

/** How Node, Chromium, Firefox and Safari each word a `fetch` that reached no server. */
const UNREACHED = /^(fetch failed|failed to fetch|networkerror|load failed)/i;

const REASONS: readonly (readonly [FailureReason, (cause: unknown) => boolean])[] = [
  ['rate limit', (cause) => cause instanceof LimitTooLong || statusOf(cause) === 429],
  ['timed out', (cause) => timedOut(cause) || (cause instanceof Error && cause.name === 'TimeoutError')],
  ['instance failed', (cause) => statusOf(cause) >= 500],
  ['refused', (cause) => statusOf(cause) >= 400],
  ['unreachable', (cause) => cause instanceof TypeError && UNREACHED.test(cause.message)],
];

export const reasonFor = (cause: unknown): FailureReason => {
  const causes = causesOf(cause);

  return REASONS.find(([, matches]) => causes.some(matches))?.[0] ?? 'other';
};

export const gatherInBrowser = async (
  of: Whose,
  through: GitLabTransport,
  onto: Shelf,
  filling: (run: Run) => void,
  tell: (told: Told) => void = tellTheService,
  now: () => number = Date.now,
): Promise<Run> => {
  const startedAt = now();
  const arrivals: Arrival[] = [];
  let run: Run = { ...of, startedAt, arrivals: [] };

  tell({ state: 'started' });

  const put = async (next: Run): Promise<void> => {
    run = next;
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

  const ended = async (failure?: FailureReason): Promise<void> => {
    const endedMs = now() - startedAt;

    run = { ...run, endedMs, failure };
    tell(failure === undefined ? { state: 'gathered', seconds: endedMs / MS } : { state: 'stopped', reason: failure });
    filling(run);
    await onto.put(run);
  };

  const logger = narrating();

  try {
    await gather({
      transport: through,
      pause: aPauseSaying(logger, REQUESTS_PER_MINUTE),
      config: { instanceUrl: of.instanceUrl, username: of.username, year: of.year, publicOnly: true },
      sink,
      logger,
      // A browser has no async context, so every request is charged to nobody rather than to a guess.
      scope: UNSCOPED,
    });
    await ended();
  } catch (cause) {
    await ended(reasonFor(cause));
  }

  return run;
};
