import { createHash } from 'node:crypto';

export const RATIONED = 'rationed';

export type Rationed = typeof RATIONED;

export const ASKED_TOO_OFTEN = 'This service has been asked too often from here. Try again later.';

export type Asked<Answer> = { readonly answer: Answer } | 'refused' | 'unanswered';

interface Lasting {
  readonly secondsLeft: number | null;
}

export interface Rationing {
  held<Answer extends Lasting>(
    key: string,
    ask: () => Promise<Asked<Answer>>,
    afresh?: boolean,
  ): Promise<Answer | undefined>;
  presented<Answer extends Lasting>(
    key: string,
    client: string,
    ask: () => Promise<Asked<Answer>>,
  ): Promise<Answer | undefined | Rationed>;
  publishing(viewer: string): { accepted(): void; refused(): void } | Rationed;
  replaying(viewer: string): Rationed | undefined;
}

const A_MINUTE_MS = 60_000;

const SESSION_VOUCHED_MS = 10 * A_MINUTE_MS;

const SECOND_MS = 1000;

const COOLDOWN_MS = 10 * A_MINUTE_MS;

const AT_ONCE = 4;

const PER_CLIENT = 10;

const ACROSS_ALL = 200;

const ROUNDS_PER_VIEWER = 30;

/** Runway's proxy appends the address it saw and then its own: everything further left is the client's to write. */
export const clientIn = (headers: Headers): string => {
  const entries = (headers.get('x-forwarded-for') ?? '').split(',').map((entry) => entry.trim());

  return entries.length < 2 ? '' : entries[entries.length - 2];
};

const hashed = (key: string): string => createHash('sha256').update(key).digest('base64url');

const renewed = <Key, Value>(entries: Map<Key, Value>, key: Key, value: Value) => {
  entries.delete(key);
  entries.set(key, value);
};

const forgetting = <Key, Value>(entries: Map<Key, Value>, stale: (value: Value) => boolean) => {
  for (const [key, value] of entries) {
    if (!stale(value)) return;
    entries.delete(key);
  }
};

const aMinutesAsks = (clock: () => number) => {
  const asks: number[] = [];

  const asked = (): number => {
    while (asks.length > 0 && clock() - asks[0] >= A_MINUTE_MS) asks.shift();
    return asks.length;
  };

  return {
    full: (allowed: number): boolean => asked() >= allowed,
    idle: (): boolean => asked() === 0,
    spend: () => asks.push(clock()),
  };
};

const inTurn = (atOnce: number) => {
  const waiting: (() => void)[] = [];
  let underway = 0;

  return async <Answer>(ask: () => Promise<Answer>): Promise<Answer> => {
    if (underway >= atOnce) await new Promise<void>((turn) => waiting.push(turn));
    else underway++;
    try {
      return await ask();
    } finally {
      const next = waiting.shift();

      if (next === undefined) underway--;
      else next();
    }
  };
};

export const aRationing = (clock: () => number = Date.now): Rationing => {
  const acrossAll = aMinutesAsks(clock);
  const byClient = new Map<string, ReturnType<typeof aMinutesAsks>>();
  const answered = new Map<string, { readonly at: number; readonly answer: Lasting | 'refused' }>();
  const underway = new Map<string, Promise<Asked<Lasting>>>();
  const heldInTurn = inTurn(AT_ONCE);
  const accepted = new Map<string, number>();
  const publishing = new Set<string>();
  const rounds = new Map<string, ReturnType<typeof aMinutesAsks>>();

  const recalled = <Answer extends Lasting>(hash: string, lastsMs: number): Answer | 'refused' | undefined => {
    forgetting(answered, ({ at }) => clock() - at >= SESSION_VOUCHED_MS);
    const remembered = answered.get(hash);

    if (remembered === undefined) return undefined;
    const age = clock() - remembered.at;
    const { answer } = remembered;

    if (answer === 'refused') return age < A_MINUTE_MS ? answer : undefined;
    const left = answer.secondsLeft === null ? null : answer.secondsLeft - Math.ceil(age / SECOND_MS);

    return age >= lastsMs || (left !== null && left <= 0) ? undefined : { ...(answer as Answer), secondsLeft: left };
  };

  const once = async <Answer extends Lasting>(hash: string, ask: () => Promise<Asked<Answer>>) => {
    const asking = underway.get(hash) ?? ask();

    underway.set(hash, asking);
    try {
      const asked = (await asking) as Asked<Answer>;

      if (asked !== 'unanswered') {
        renewed(answered, hash, { at: clock(), answer: asked === 'refused' ? asked : asked.answer });
      }
      return typeof asked === 'object' ? asked.answer : undefined;
    } finally {
      underway.delete(hash);
    }
  };

  return {
    held: async <Answer extends Lasting>(key: string, ask: () => Promise<Asked<Answer>>, afresh?: boolean) => {
      const hash = hashed(key);
      const remembered = afresh ? undefined : recalled<Answer>(hash, SESSION_VOUCHED_MS);

      if (remembered !== undefined) return remembered === 'refused' ? undefined : remembered;
      return once(hash, () => heldInTurn(ask));
    },
    presented: async <Answer extends Lasting>(key: string, client: string, ask: () => Promise<Asked<Answer>>) => {
      const hash = hashed(key);
      const remembered = recalled<Answer>(hash, A_MINUTE_MS);

      if (remembered !== undefined) return remembered === 'refused' ? undefined : remembered;

      if (!underway.has(hash)) {
        forgetting(byClient, (asks) => asks.idle());
        const fromClient = byClient.get(client) ?? aMinutesAsks(clock);

        if (fromClient.full(PER_CLIENT) || acrossAll.full(ACROSS_ALL)) return RATIONED;
        fromClient.spend();
        acrossAll.spend();
        renewed(byClient, client, fromClient);
      }

      return once(hash, ask);
    },
    publishing: (viewer) => {
      forgetting(accepted, (at) => clock() - at >= COOLDOWN_MS);

      if (publishing.has(viewer) || accepted.has(viewer)) return RATIONED;
      publishing.add(viewer);
      return {
        accepted: () => {
          publishing.delete(viewer);
          renewed(accepted, viewer, clock());
        },
        refused: () => publishing.delete(viewer),
      };
    },
    replaying: (viewer) => {
      forgetting(rounds, (asks) => asks.idle());
      const fromViewer = rounds.get(viewer) ?? aMinutesAsks(clock);

      if (fromViewer.full(ROUNDS_PER_VIEWER)) return RATIONED;
      fromViewer.spend();
      renewed(rounds, viewer, fromViewer);
      return undefined;
    },
  };
};

export const theRationing = aRationing();
