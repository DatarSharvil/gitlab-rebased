import { createHash } from 'node:crypto';

export const RATIONED = 'rationed';

export type Rationed = typeof RATIONED;

export const ASKED_TOO_OFTEN = 'This service has been asked too often from here. Try again later.';

export type Asked<Answer> = { readonly answer: Answer } | 'refused' | 'unanswered';

interface Lasting {
  readonly secondsLeft: number | null;
}

export interface Rationing {
  held<Answer extends Lasting>(key: string, ask: () => Promise<Asked<Answer>>): Promise<Answer | undefined>;
  presented<Answer extends Lasting>(
    key: string,
    client: string,
    ask: () => Promise<Asked<Answer>>,
  ): Promise<Answer | undefined | Rationed>;
  publishing(viewer: string): Publishing | Rationed;
}

export interface Publishing {
  accepted(): void;
  refused(): void;
}

const A_MINUTE_MS = 60_000;

const SECOND_MS = 1000;

const COOLDOWN_MS = 10 * A_MINUTE_MS;

const AT_ONCE = 4;

const PER_CLIENT = 10;

const ACROSS_ALL = 200;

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

const aMinutesMemory = <Held>(clock: () => number) => {
  const held = new Map<string, { readonly at: number; readonly held: Held }>();

  return {
    recalled: (key: string): { readonly at: number; readonly held: Held } | undefined => {
      forgetting(held, ({ at }) => clock() - at >= A_MINUTE_MS);
      return held.get(key);
    },
    remember: (key: string, remembered: Held) => renewed(held, key, { at: clock(), held: remembered }),
  };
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
  const refused = aMinutesMemory<true>(clock);
  const vouched = aMinutesMemory<Lasting>(clock);
  const underway = new Map<string, Promise<Asked<Lasting>>>();
  const heldInTurn = inTurn(AT_ONCE);
  const accepted = new Map<string, number>();
  const publishing = new Set<string>();

  const stillVouched = <Answer extends Lasting>(hash: string): Answer | undefined => {
    const remembered = vouched.recalled(hash);

    if (remembered === undefined) return undefined;
    const { secondsLeft } = remembered.held;
    const left = secondsLeft === null ? null : secondsLeft - Math.ceil((clock() - remembered.at) / SECOND_MS);

    return left !== null && left <= 0 ? undefined : { ...(remembered.held as Answer), secondsLeft: left };
  };

  const once = async <Answer extends Lasting>(hash: string, ask: () => Promise<Asked<Answer>>) => {
    const asking = underway.get(hash) ?? ask();

    underway.set(hash, asking);
    try {
      const asked = (await asking) as Asked<Answer>;

      if (typeof asked === 'object') vouched.remember(hash, asked.answer);
      return asked;
    } finally {
      underway.delete(hash);
    }
  };

  return {
    held: async <Answer extends Lasting>(key: string, ask: () => Promise<Asked<Answer>>) => {
      const hash = hashed(key);
      const remembered = stillVouched<Answer>(hash);

      if (remembered !== undefined) return remembered;

      const asked = await once(hash, () => heldInTurn(ask));

      return typeof asked === 'object' ? asked.answer : undefined;
    },
    presented: async <Answer extends Lasting>(key: string, client: string, ask: () => Promise<Asked<Answer>>) => {
      const hash = hashed(key);
      const remembered = stillVouched<Answer>(hash);

      if (remembered !== undefined) return remembered;
      if (refused.recalled(hash) !== undefined) return undefined;

      if (!underway.has(hash)) {
        forgetting(byClient, (asks) => asks.idle());
        const fromClient = byClient.get(client) ?? aMinutesAsks(clock);

        if (fromClient.full(PER_CLIENT) || acrossAll.full(ACROSS_ALL)) return RATIONED;
        fromClient.spend();
        acrossAll.spend();
        renewed(byClient, client, fromClient);
      }

      const asked = await once(hash, ask);

      if (asked === 'refused') refused.remember(hash, true);
      return typeof asked === 'object' ? asked.answer : undefined;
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
  };
};

export const theRationing = aRationing();
