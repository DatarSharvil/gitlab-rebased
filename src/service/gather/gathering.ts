import { UNSCOPED } from '~/cli/census';
import { type GitLabTransport, httpTransport } from '~/cli/client';
import { gather } from '~/cli/gather';
import type { Logger } from '~/cli/logger';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { ApiRequestError } from '~/cli/request_failure';
import type { Sink } from '~/cli/sink';
import { type Application, type Authorisation, failureIn } from '../authorising/authorisation';
import type { Arrival, Run, Shelf, Whose } from './shelf';

/** What a gather stops with, where the lifetime the instance issued ran out while it was still going. */
export const RAN_OUT = 'The authorisation ran out before the gather finished';

/**
 * A stopped run rather than a retried one: with no status the client reads a failure as worth
 * sending again, backing off between attempts until they run out, and this one cannot come good.
 * `401` because that is what the instance would have answered, and it is a refusal it never retries.
 */
const ranOut = (): ApiRequestError => new ApiRequestError(RAN_OUT, { status: 401 });

/**
 * How a browser reads the API with what a viewer granted it, for as long as that is a credential.
 * Here rather than beside the dance that obtained it, because every island there is on a page that
 * gathers nothing, and the API client is most of what a gather weighs.
 *
 * A bearer token on every route: this one is Doorkeeper's, and a run carrying it the way the fork
 * path carries a personal access token would be refused everywhere the CLI asks the other way.
 *
 * Expiry is refused here rather than sent. The lifetime is known, an administrator can cut it to
 * less than a run takes, and a gather can therefore outlive its own authorisation — after which
 * there is no reason left to send a credential anywhere.
 */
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

/**
 * One count a record set carries, under the name the schema gave the field. Not a **figure**, which
 * is the computation a page shows the result of: this is one of `figuresIn`'s results.
 */
export interface Tally {
  readonly label: string;
  readonly count: number;
}

const BEFORE_A_CAPITAL = /(?=[A-Z])/;

/**
 * What a record set shows on arrival. Every array in one is a list of records, so these are the
 * set's own shape rather than a table beside it that a field added later would not be in — and a
 * set that is a single record, or a set of flags, shows that it arrived and no number.
 */
export const figuresIn = (records: unknown): Tally[] => {
  if (records === null || typeof records !== 'object') return [];

  return Object.entries(records).flatMap(([field, held]) =>
    Array.isArray(held) ? [{ label: field.split(BEFORE_A_CAPITAL).join(' ').toLowerCase(), count: held.length }] : [],
  );
};

/**
 * When the page first had a number on it, which is not when the first record set arrived: the
 * capabilities and the reader's own details are each one record, and neither is a count of anything.
 */
export const firstFigureMs = (run: Run): number | undefined =>
  run.arrivals.find((arrival) => figuresIn(arrival.records).length > 0)?.afterMs;

/** How many record sets a whole report is, which is what a run in progress is counted against. */
export const EVERY_SET = PUBLISHED_FILES.length;

/**
 * The sets a whole report has that this run has not, so a wait has names on it rather than being a
 * page that has stopped changing. Named as a set and not as an order: which one is next is the
 * chain's business, and the chain does not publish it.
 */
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

/**
 * Where a run narrates itself here. The console, and every level of it: `logger.safe` is withheld
 * under CI because a fork's job log is published, and nothing in a browser is — this one is read by
 * the person whose work the run is about, on their own machine.
 */
const narrating = (prefix = ''): Logger => {
  const say = (message: string): void => {
    console.info(`${prefix}${message}`);
  };

  return {
    info: say,
    success: say,
    warning: say,
    safe: say,
    error: (message) => {
      console.error(`${prefix}${message}`);
    },
    prefixed: (under) => narrating(`${prefix}${under} `),
  };
};

/** A cause chain long enough for any wrapping here, and short enough that one pointing at itself ends. */
const MOST_CAUSES = 10;

/**
 * What a failure started as. The client wraps whatever it gave up on and the processor wraps that,
 * so the message on top names the step that failed rather than the reason it did.
 */
export const whyItStopped = (cause: unknown): string => {
  let deepest = cause;

  for (let depth = 0; depth < MOST_CAUSES && deepest instanceof Error && deepest.cause !== undefined; depth++) {
    deepest = deepest.cause;
  }

  return failureIn(deepest);
};

/**
 * A gather, in the browser of the person it is about, reading the instance with what they granted.
 * No token reaches any server: the run is the page's, and the only thing it writes to is the shelf
 * beside it.
 *
 * Each record set is put down and reported the moment it passes its schema, which is the earliest
 * anything can be shown of it. The order is the chain's, and the chain is not ordered by cost —
 * the network graph alone is most of a run, and it runs second to last.
 */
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

  // Before the first request: a browser that will not keep a gather says so now rather than in
  // five minutes, when saying it means telling somebody their run is gone.
  await put(run);

  const sink: Sink = {
    write: async (name, records) => {
      arrivals.push({ name, records, afterMs: now() - startedAt });
      await put({ ...run, arrivals: [...arrivals] });
    },
  };

  /**
   * Shown before it is kept, which is the other way round from an arrival: the run is over, so
   * there is nothing after this to be shown ahead of — and a write that failed here would
   * otherwise replace the reason the run stopped with the reason it could not be written down.
   */
  const ended = async (why: Pick<Run, 'failure'>): Promise<void> => {
    run = { ...run, endedMs: now() - startedAt, ...why };
    filling(run);
    await onto.put(run);
  };

  try {
    await gather({
      transport: through,
      // Their own work, read in their own browser, published nowhere: there is nothing here for the
      // fork path's public-only run to protect.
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
