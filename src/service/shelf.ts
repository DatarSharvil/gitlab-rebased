import { z } from 'zod';

export interface Arrival {
  readonly name: string;
  readonly records: unknown;
  /** From the run starting to this set passing its schema, which is when a page can first show it. */
  readonly afterMs: number;
}

/** Whose a gather is and of what: the account, the year it reads, and the instance it reads. */
export interface Whose {
  /** As the instance answered it. A username can be released and re-registered; an account cannot. */
  readonly account: number;
  readonly username: string;
  readonly year: number;
  readonly instanceUrl: string;
}

/** A gather a browser ran: complete, still going, or as far as it got before it stopped. */
export interface Run extends Whose {
  readonly startedAt: number;
  readonly arrivals: readonly Arrival[];
  /** From the run starting to it ending, whichever way it ended. Absent on one still going. */
  readonly endedMs?: number;
  /** Why it stopped short, absent on one that did not. */
  readonly failure?: string;
}

/**
 * The two operations of an object store the shelf uses, named as an interface so the module can be
 * exercised where there is no database.
 */
export interface Kept {
  put(key: string, value: unknown): Promise<void>;
  taken(key: string): Promise<unknown>;
}

/**
 * Where a browser puts a gather down. A run takes minutes, and the tab it runs in loses to being
 * backgrounded and to a phone reclaiming it, so what arrived is written as it arrives rather than
 * at the end.
 */
export interface Shelf {
  put(run: Run): Promise<void>;
  taken(account: number, year: number): Promise<Run | undefined>;
}

/** Everything a run is except the records, which were put down having already passed their schemas. */
const runSchema = z.object({
  account: z.number(),
  username: z.string().min(1),
  year: z.number(),
  instanceUrl: z.string().min(1),
  startedAt: z.number(),
  arrivals: z.array(z.object({ name: z.string().min(1), afterMs: z.number() })),
  endedMs: z.number().optional(),
  failure: z.string().optional(),
});

/** Which run a run is, and the account rather than the username, because that is what cannot change hands. */
export const shelvedAt = (account: number, year: number): string => `${account}/${year}`;

const DATABASE = 'rebased';
const RUNS = 'gathers';

/**
 * Bumped where what a run holds changes shape. The upgrade below drops the store, so a run written
 * by an older page is gone rather than read as one this page understands.
 */
const VERSION = 1;

const NO_REASON_GIVEN = 'This browser would not keep the gather, and said nothing about why';

const ANOTHER_TAB = 'Another tab of this page is open on an older version of the store — close it and reload';

const failing = (error: DOMException | null): Error => new Error(error?.message ?? NO_REASON_GIVEN);

const answered = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(failing(request.error));
  });

/** Opened once: a run writes once per record set, and each open of its own waits on the last. */
let opening: Promise<IDBDatabase> | undefined;

const database = (): Promise<IDBDatabase> => {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, VERSION);

    request.onupgradeneeded = () => {
      if (request.result.objectStoreNames.contains(RUNS)) request.result.deleteObjectStore(RUNS);
      request.result.createObjectStore(RUNS);
    };
    const refuse = (error: DOMException | null): void => {
      // Forgotten, so a later run opens it again rather than a refusal once being one for the life
      // of the page.
      opening = undefined;
      reject(failing(error));
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => refuse(request.error);
    // An upgrade waits on every other tab holding the old version, and nothing here closes one, so
    // unanswered this is a gather that never starts and never says why.
    request.onblocked = () => refuse(new DOMException(ANOTHER_TAB));
  });

  return opening;
};

const runs = async (mode: IDBTransactionMode): Promise<IDBObjectStore> =>
  (await database()).transaction(RUNS, mode).objectStore(RUNS);

/** Reached through a call because this module is imported where there is no database to open. */
export const inIndexedDB = (): Kept => ({
  put: async (key, value) => {
    await answered((await runs('readwrite')).put(value, key));
  },
  taken: async (key) => answered((await runs('readonly')).get(key)),
});

export const shelf = (kept: Kept = inIndexedDB()): Shelf => ({
  put: (run) => kept.put(shelvedAt(run.account, run.year), run),
  taken: async (account, year) => {
    const held = await kept.taken(shelvedAt(account, year));

    // What was read rather than what the schema returned: a record set is not in the shape above,
    // having passed its own on the way in, and parsing this one drops every key that is not.
    return runSchema.safeParse(held).success ? (held as Run) : undefined;
  },
});
