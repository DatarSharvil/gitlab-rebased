import { usernameKey } from '~/shared/usernames';
import { isYear } from '~/shared/years';
import { setsFor } from '../gather/gathering';
import { admits, PASSWORD_FIELD } from '../gating/gate';
import { log } from '../logging/serviceLog';
import type { RunQueue } from '../running/queue';
import type { GatherRun, Store, Wiped } from '../serving/store';
import { A_BATCH, refusedUnread } from '../writing/admitting';

export const OPERATOR_PATH = '/operator';

export const WIPE_PATH = `${OPERATOR_PATH}/wipe`;

export const RUNS_PATH = `${OPERATOR_PATH}/runs`;

export const USERNAMES_FIELD = 'usernames';

export const YEARS_FIELD = 'years';

export const MOST_RUNS = 1000;

export const MOST_RECENT = 100;

/** GitLab's own rule for a username, less what it refuses at the end of one. */
const A_USERNAME = /^[A-Za-z0-9_.][A-Za-z0-9_.-]{0,254}$/;

const LISTED = /[\s,]+/;

const REFUSALS = {
  password: 'That is not the password.',
  usernames: 'Name each username GitLab issued, separated by spaces, commas or lines.',
  years: 'Name each year as four digits, up to this one.',
  many: `Queue at most ${MOST_RUNS} runs at once.`,
  unavailable: 'Runs are unavailable here: this service has no account to gather as.',
} as const;

type Refusal = keyof typeof REFUSALS;

const WIPE_COUNTS = ['reports', 'gathers', 'runSets', 'sessions', 'dropped'] as const;

const QUEUE_COUNTS = ['asked', 'queued', 'cooling'] as const;

export interface Wiping {
  readonly password: string | undefined;
  readonly holding: () => Promise<{ readonly store: Store; readonly queue: RunQueue | undefined }>;
}

export interface Running {
  readonly queue: RunQueue;
  readonly instanceUrl: string;
}

export interface Queueing {
  readonly password: string | undefined;
  readonly running: () => Promise<Running | undefined>;
  readonly now?: number;
}

export interface Listing {
  readonly password: string | undefined;
  readonly store: () => Pick<Store, 'runs'>;
}

export interface Recent {
  readonly runs: readonly GatherRun[];
  readonly of: number;
  readonly headers: Readonly<Record<string, string>>;
}

export type Outcome =
  | { readonly refused: string }
  | { readonly wiped: Wiped; readonly dropped: number }
  | { readonly asked: number; readonly queued: number; readonly cooling: number };

const NOT_FOUND = (): Response => new Response(null, { status: 404 });

const NOT_KEPT = { 'cache-control': 'no-store' } as const;

const back = (said: Record<string, string | number>): Response =>
  new Response(null, {
    status: 303,
    headers: {
      location: `${OPERATOR_PATH}?${new URLSearchParams(Object.entries(said).map(([name, value]) => [name, String(value)]))}`,
      ...NOT_KEPT,
    },
  });

const refusedWith = (refusal: Refusal): Response => back({ refused: refusal });

const admitted = async (request: Request, password: string | undefined): Promise<Response | FormData> => {
  if (password === undefined) return NOT_FOUND();

  const unread = refusedUnread(request, A_BATCH);

  if (unread !== undefined) return unread;

  const sent = await request.formData();

  return (await admits(password, String(sent.get(PASSWORD_FIELD) ?? ''))) ? sent : refusedWith('password');
};

const listed = (sent: FormDataEntryValue | null, keyOf: (one: string) => string = (one) => one): string[] => {
  const all = String(sent ?? '')
    .split(LISTED)
    .filter((one) => one !== '');

  return all.filter((one, at) => all.findIndex((other) => keyOf(other) === keyOf(one)) === at);
};

export const wipedBy = async (request: Request, { password, holding }: Wiping): Promise<Response> => {
  const sent = await admitted(request, password);

  if (sent instanceof Response) return sent;

  const { store, queue } = await holding();
  const { wiped, dropped } = queue === undefined ? { wiped: await store.wipe(), dropped: 0 } : await queue.wipe();

  log.write('Store wiped', {
    reports: wiped.reports,
    gathers: wiped.gathers,
    run_sets: wiped.runSets,
    sessions: wiped.sessions,
    runs_dropped: dropped,
  });
  return back({ ...wiped, dropped });
};

export const queuedBy = async (
  request: Request,
  { password, running, now = Date.now() }: Queueing,
): Promise<Response> => {
  const sent = await admitted(request, password);

  if (sent instanceof Response) return sent;

  const usernames = listed(sent.get(USERNAMES_FIELD), usernameKey);
  const years = listed(sent.get(YEARS_FIELD));
  const thisYear = new Date(now).getUTCFullYear();

  if (usernames.length === 0 || !usernames.every((username) => A_USERNAME.test(username))) {
    return refusedWith('usernames');
  }
  if (years.length === 0 || !years.every((year) => isYear(year) && Number(year) <= thisYear)) {
    return refusedWith('years');
  }
  if (usernames.length * years.length > MOST_RUNS) return refusedWith('many');

  const onto = await running();

  if (onto === undefined) return refusedWith('unavailable');

  let queued = 0;
  let cooling = 0;

  try {
    for (const username of usernames) {
      for (const year of years) {
        const { state } = await onto.queue.ask({ username, instanceUrl: onto.instanceUrl, year: Number(year) });

        if (state === 'cooling') cooling += 1;
        if (state === 'queued' || state === 'running' || state === 'waiting') queued += 1;
      }
    }
  } finally {
    log.write('Runs queued', { accounts: usernames.length, years: years.length, queued, cooling });
  }
  return back({ asked: usernames.length * years.length, queued, cooling });
};

export const recentBy = async (request: Request, { password, store }: Listing): Promise<Response | Recent> => {
  const sent = await admitted(request, password);

  if (sent instanceof Response) return sent;

  return { runs: await store().runs(MOST_RECENT), of: setsFor({}), headers: NOT_KEPT };
};

const countsIn = <Name extends string>(
  asked: URLSearchParams,
  names: readonly Name[],
): Record<Name, number> | undefined => {
  const counts = names.map((name) => [name, Number(asked.get(name) ?? Number.NaN)] as const);

  return counts.every(([, count]) => Number.isSafeInteger(count) && count >= 0)
    ? (Object.fromEntries(counts) as Record<Name, number>)
    : undefined;
};

const outcomeIn = (asked: URLSearchParams): Outcome | undefined => {
  const refusal = asked.get('refused');

  if (refusal !== null) return Object.hasOwn(REFUSALS, refusal) ? { refused: REFUSALS[refusal as Refusal] } : undefined;

  const wiped = countsIn(asked, WIPE_COUNTS);

  if (wiped !== undefined) {
    const { dropped, ...counts } = wiped;

    return { wiped: counts, dropped };
  }
  return countsIn(asked, QUEUE_COUNTS);
};

export const pageAt = (url: URL, password: string | undefined): Response | { readonly outcome?: Outcome } =>
  password === undefined ? NOT_FOUND() : { outcome: outcomeIn(url.searchParams) };
