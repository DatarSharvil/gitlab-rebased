import { usernameKey } from '~/shared/usernames';
import { isYear } from '~/shared/years';
import { log } from '../logging/serviceLog';
import { EVERY_SET } from '../running/gathering';
import type { RunQueue } from '../running/queue';
import { FIRST_YEAR } from '../serving/firstYear';
import type { GatherRun, Store } from '../serving/store';
import { A_BATCH, A_PASSWORD, refusedUnread } from '../writing/admitting';
import { admits, PASSWORD_FIELD, unlocked, unlockedCookie } from './gate';
import { A_USERNAME, BATCH_YEAR, type Batch, CHUNKS, chunksOf, inChunk, teamFrom, unrun } from './teamBatch';

export const OPERATOR_PATH = '/operator';

export const UNLOCK_PATH = `${OPERATOR_PATH}/unlock`;

export const WIPE_PATH = `${OPERATOR_PATH}/wipe`;

export const RUNS_PATH = `${OPERATOR_PATH}/runs`;

export const TEAM_PATH = `${OPERATOR_PATH}/team`;

export const USERNAMES_FIELD = 'usernames';

export const YEARS_FIELD = 'years';

export const CHUNK_FIELD = 'chunk';

export const ACTION_FIELD = 'action';

export const MOST_RUNS = 1000;

export const MOST_RECENT = 100;

const EVERY_RUN_KEPT = Number.MAX_SAFE_INTEGER;

const LISTED = /[\s,]+/;

const REFUSALS = {
  usernames: 'Name each username GitLab issued, separated by spaces, commas or lines.',
  years: `Name each year as four digits, from ${FIRST_YEAR} up to this one.`,
  many: `Queue at most ${MOST_RUNS} runs at once.`,
  unavailable: 'Runs are unavailable here: this service has no account to gather as.',
  chunk: `Run or stop a chunk from 1 to ${CHUNKS}.`,
  team: 'Nothing was queued or called off: team.yml could not be read, as Team batch says.',
} as const;

type Refusal = keyof typeof REFUSALS;

const QUEUE_COUNTS = ['asked', 'queued', 'cooling'] as const;

const RAN_COUNTS = ['chunkRun', 'queued'] as const;

const STOPPED_COUNTS = ['chunkStopped', 'calledOff'] as const;

const ACTIONS = ['run', 'stop'] as const;

type Action = (typeof ACTIONS)[number];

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
  readonly store: () => Pick<Store, 'runs' | 'list'>;
  readonly send: typeof fetch;
}

export interface Batching extends Queueing, Showing {}

export interface Recent {
  readonly runs: readonly GatherRun[];
  readonly of: number;
}

export type Outcome =
  | { readonly refused: string }
  | { readonly asked: number; readonly queued: number; readonly cooling: number }
  | { readonly chunkRun: number; readonly queued: number }
  | { readonly chunkStopped: number; readonly calledOff: number };

export interface Page {
  readonly outcome?: Outcome;
  readonly recent: Recent;
  readonly batch: Batch;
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

  const store = showing.store();
  const [team, stored, runs] = await Promise.all([teamFrom(showing.send), store.list(), store.runs(EVERY_RUN_KEPT)]);

  return {
    outcome: outcomeIn(new URL(request.url).searchParams),
    recent: { runs: runs.slice(0, MOST_RECENT), of: EVERY_SET },
    batch: 'unread' in team ? team : { chunks: chunksOf(team.usernames, stored, runs) },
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
  if (
    years.length === 0 ||
    !years.every((year) => isYear(year) && Number(year) >= FIRST_YEAR && Number(year) <= thisYear)
  ) {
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

const chunkIn = (sent: FormDataEntryValue | null): number | undefined => {
  const chunk = Number(sent ?? Number.NaN);

  return Number.isInteger(chunk) && chunk >= 1 && chunk <= CHUNKS ? chunk : undefined;
};

const actionIn = (sent: FormDataEntryValue | null): Action | undefined => ACTIONS.find((action) => action === sent);

export const batchedBy = async (request: Request, batching: Batching): Promise<Response> => {
  const { running, store, send } = batching;
  const sent = await admitted(request, batching);

  if (sent instanceof Response) return sent;

  const chunk = chunkIn(sent.get(CHUNK_FIELD));
  const action = actionIn(sent.get(ACTION_FIELD));

  if (chunk === undefined || action === undefined) return refusedWith('chunk');

  const onto = await running();

  if (onto === undefined) return refusedWith('unavailable');

  const team = await teamFrom(send);

  if ('unread' in team) {
    log.write('Team batch refused', { chunk, why: team.why });
    return refusedWith('team');
  }

  const people = inChunk(team.usernames, chunk);

  if (action === 'stop') {
    const calledOff = await onto.queue.callOff(people.map((username) => ({ username, year: BATCH_YEAR })));

    log.write('Team batch stopped', { chunk, people: people.length, called_off: calledOff });
    return back({ chunkStopped: chunk, calledOff });
  }

  const kept = store();
  const [stored, runs] = await Promise.all([kept.list(), kept.runs(EVERY_RUN_KEPT)]);
  let queued = 0;

  try {
    for (const username of unrun(people, stored, runs)) {
      const { state } = await onto.queue.ask({ username, instanceUrl: onto.instanceUrl, year: BATCH_YEAR });

      if (state === 'queued' || state === 'running' || state === 'waiting') queued += 1;
    }
  } finally {
    log.write('Team batch queued', { chunk, people: people.length, queued });
  }
  return back({ chunkRun: chunk, queued });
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

  return countsIn(asked, QUEUE_COUNTS) ?? countsIn(asked, RAN_COUNTS) ?? countsIn(asked, STOPPED_COUNTS);
};
