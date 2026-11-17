import { usernameKey } from '~/shared/usernames';
import { isYear } from '~/shared/years';
import { EVERY_SET } from '../gather/gathering';
import { log } from '../logging/serviceLog';
import type { RunQueue } from '../running/queue';
import type { GatherRun, Store } from '../serving/store';
import { A_BATCH, A_PASSWORD, refusedUnread } from '../writing/admitting';
import { admits, PASSWORD_FIELD, unlocked, unlockedCookie } from './gate';

export const OPERATOR_PATH = '/operator';

export const UNLOCK_PATH = `${OPERATOR_PATH}/unlock`;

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
  usernames: 'Name each username GitLab issued, separated by spaces, commas or lines.',
  years: 'Name each year as four digits, up to this one.',
  many: `Queue at most ${MOST_RUNS} runs at once.`,
  unavailable: 'Runs are unavailable here: this service has no account to gather as.',
} as const;

type Refusal = keyof typeof REFUSALS;

const QUEUE_COUNTS = ['asked', 'queued', 'cooling'] as const;

export type Operator = 'operator' | 'nobody' | 'unanswered';

export type Operating = (request: Request, asking?: { readonly afresh?: boolean }) => Promise<Operator>;

export interface Admitting {
  readonly password: string | undefined;
  readonly operator: Operating;
}

export interface Wiping extends Admitting {
  readonly holding: () => Promise<{ readonly store: Store; readonly queue: RunQueue | undefined }>;
}

export interface Running {
  readonly queue: RunQueue;
  readonly instanceUrl: string;
}

export interface Queueing extends Admitting {
  readonly running: () => Promise<Running | undefined>;
  readonly now?: number;
}

export interface Showing extends Admitting {
  readonly store: () => Pick<Store, 'runs'>;
}

export interface Recent {
  readonly runs: readonly GatherRun[];
  readonly of: number;
}

export type Outcome =
  | { readonly refused: string }
  | { readonly asked: number; readonly queued: number; readonly cooling: number };

export interface Page {
  readonly outcome?: Outcome;
  readonly recent: Recent;
  readonly headers: Readonly<Record<string, string>>;
}

export interface Unlocking {
  readonly refused: boolean;
  readonly headers: Readonly<Record<string, string>>;
}

const NOT_KEPT = { 'cache-control': 'no-store' } as const;

const answered = (status: number, headers: Record<string, string> = {}): Response =>
  new Response(null, { status, headers: { ...NOT_KEPT, ...headers } });

const back = (said: Record<string, string | number>): Response =>
  answered(303, {
    location: `${OPERATOR_PATH}?${new URLSearchParams(Object.entries(said).map(([name, value]) => [name, String(value)]))}`,
  });

const refusedWith = (refusal: Refusal): Response => back({ refused: refusal });

const operatorsGate = async (request: Request, { password, operator }: Admitting): Promise<Response | string> => {
  if (password === undefined) return answered(404);

  const who = await operator(request, request.method === 'GET' ? {} : { afresh: true });

  if (who === 'nobody') return answered(404);
  if (who === 'unanswered') return answered(503);
  return password;
};

const throughTheGate = async (request: Request, admitting: Admitting): Promise<Response | undefined> => {
  const password = await operatorsGate(request, admitting);

  if (password instanceof Response) return password;
  return (await unlocked(request, password)) ? undefined : answered(303, { location: UNLOCK_PATH });
};

const admitted = async (request: Request, admitting: Admitting): Promise<Response | FormData> => {
  const refusal = (await throughTheGate(request, admitting)) ?? refusedUnread(request, A_BATCH);

  return refusal ?? request.formData();
};

export const unlockingBy = async (request: Request, admitting: Admitting): Promise<Response | Unlocking> => {
  const password = await operatorsGate(request, admitting);

  if (password instanceof Response) return password;
  if (request.method !== 'POST') return { refused: false, headers: NOT_KEPT };

  const unread = refusedUnread(request, A_PASSWORD);

  if (unread !== undefined) return unread;

  const sent = await request.formData();

  if (!(await admits(password, String(sent.get(PASSWORD_FIELD) ?? '')))) return { refused: true, headers: NOT_KEPT };
  return answered(303, { location: OPERATOR_PATH, 'set-cookie': await unlockedCookie(password, OPERATOR_PATH) });
};

export const pageAt = async (request: Request, showing: Showing): Promise<Response | Page> => {
  const refusal = await throughTheGate(request, showing);

  if (refusal !== undefined) return refusal;
  return {
    outcome: outcomeIn(new URL(request.url).searchParams),
    recent: { runs: await showing.store().runs(MOST_RECENT), of: EVERY_SET },
    headers: NOT_KEPT,
  };
};

const listed = (sent: FormDataEntryValue | null, keyOf: (one: string) => string = (one) => one): string[] => {
  const all = String(sent ?? '')
    .split(LISTED)
    .filter((one) => one !== '');

  return all.filter((one, at) => all.findIndex((other) => keyOf(other) === keyOf(one)) === at);
};

export const wipedBy = async (request: Request, wiping: Wiping): Promise<Response> => {
  const sent = await admitted(request, wiping);

  if (sent instanceof Response) return sent;

  const { store, queue } = await wiping.holding();
  const { wiped, dropped } = queue === undefined ? { wiped: await store.wipe(), dropped: 0 } : await queue.wipe();

  log.write('Store wiped', {
    reports: wiped.reports,
    gathers: wiped.gathers,
    run_sets: wiped.runSets,
    sessions: wiped.sessions,
    runs_dropped: dropped,
  });
  return answered(303, { location: '/' });
};

export const queuedBy = async (request: Request, queueing: Queueing): Promise<Response> => {
  const { running, now = Date.now() } = queueing;
  const sent = await admitted(request, queueing);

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

  return countsIn(asked, QUEUE_COUNTS);
};
