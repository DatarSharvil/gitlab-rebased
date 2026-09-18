import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { usernameKey } from '~/shared/usernames';

/** Whose token a run held. A report gathered by anyone but the subject saw their public work alone. */
export const TOKEN_OWNERS = ['subject', 'other'] as const;

export type TokenOwner = (typeof TOKEN_OWNERS)[number];

/**
 * What a run recorded about itself. No published file carries any of it, so a store holding
 * reports from more than one instance, or gathered by more than one kind of token, cannot render
 * them correctly unless the row does.
 */
export interface Provenance {
  /** The instance the run read: every link on a page follows the one its report came from. */
  readonly instanceUrl: string;
  /** When it read it. The year is finished; a report of it can still be gathered again. */
  readonly gatheredAt: string;
  readonly tokenOwner: TokenOwner;
}

/** Where one report answers: the person it is about, and the year it is of. */
export interface ReportAddress {
  /** Which person. A username can be released and re-registered; `user_info.id` cannot. */
  readonly subjectId: string;
  /** The spelling the account has, which is the one address the report answers at. */
  readonly username: string;
  /** No published file carries it, and every island filters its records by it. */
  readonly year: string;
}

export interface StoredReport extends ReportAddress {
  readonly provenance: Provenance;
  /** The published files as one value, unparsed: the gate is what a reader puts them through. */
  readonly report: unknown;
}

/**
 * A gather the server itself ran: still going, finished, or as far as it got before it stopped. The
 * browser's own runs are on the **shelf** in the tab that ran them; these are the server's, and are
 * the only record that one was started at all.
 */
export interface GatherRun {
  readonly id: string;
  /** Who it is of, as the run was asked for them: a run has no account number until it has read one. */
  readonly username: string;
  readonly year: string;
  readonly instanceUrl: string;
  readonly startedAt: string;
  /** How many record sets have arrived, out of the whole report's. */
  readonly sets: number;
  /** When it ended, whichever way it ended. Absent on one still going. */
  readonly endedAt?: string;
  /**
   * Why it stopped short, absent on one that did not. What a run was reading when it stopped is the
   * subject's work, so this is held beside the reports and served on no route: #187 is what groups
   * it into something a route may answer with.
   */
  readonly failure?: string;
}

export interface ReportStore {
  /** The report a URL asks for, by the name it spells and the year it names. */
  find(subject: string, year: string): StoredReport | undefined;
  save(stored: StoredReport): void;
  /**
   * Every report it holds. No request asks this; the smoke run does, because a run told which
   * reports to expect passes a store that loaded none of them.
   */
  list(): ReportAddress[];
  /**
   * Which years it holds a report of that subject for. A signed-in viewer is told a username and
   * no year, so this is how a page offers them their own without guessing one.
   */
  yearsFor(subject: string): string[];
  close(): void;
}

/** One file, and so one connection: the reports a route answers out of, and the runs that write them. */
export interface Store extends ReportStore {
  /** A run as it stands: kept when it starts, again as each record set arrives, and once when it ends. */
  keep(run: GatherRun): void;
  /** Every run it holds, the most recently started first. */
  runs(): GatherRun[];
}

/** Under `tmp/`, which is git-ignored and is where everything else generated here goes. */
const DEFAULT_DATABASE = 'tmp/reports.db';

/**
 * Read per call rather than once, so a test that points a store elsewhere is not deciding it for
 * whatever opened one first.
 */
export const databasePath = (): string => process.env.REBASED_DATABASE || DEFAULT_DATABASE;

/** How long a write waits on another rather than failing the moment the two collide. */
const BUSY_TIMEOUT_MS = 5_000;

/**
 * Under the journal SQLite defaults to, a reader and a writer exclude each other: a `store:load`
 * overlapping a request fails one of the two, and with no timeout it fails it on the spot. WAL is
 * what lets a request read the last committed report while the next one is being written.
 *
 * `synchronous` is left where it is, so a commit still reaches the disk before it is one.
 *
 * The timeout is set first because setting the journal mode takes a brief exclusive lock itself:
 * two openings collide over that statement, and one made before the timeout fails on the spot.
 */
const CONNECTION = `
  PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS};
  PRAGMA journal_mode = WAL;
`;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS reports (
    subject_id   TEXT NOT NULL,
    year         TEXT NOT NULL,
    username     TEXT NOT NULL,
    username_key TEXT NOT NULL,
    instance_url TEXT NOT NULL,
    gathered_at  TEXT NOT NULL,
    token_owner  TEXT NOT NULL,
    report       TEXT NOT NULL,
    PRIMARY KEY (subject_id, year)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS reports_by_address ON reports (username_key, year);
  CREATE TABLE IF NOT EXISTS gathers (
    id           TEXT NOT NULL PRIMARY KEY,
    username     TEXT NOT NULL,
    year         TEXT NOT NULL,
    instance_url TEXT NOT NULL,
    started_at   TEXT NOT NULL,
    sets         INTEGER NOT NULL,
    ended_at     TEXT,
    failure      TEXT
  ) STRICT;
`;

const SAVE = `
  INSERT INTO reports (subject_id, year, username, username_key, instance_url, gathered_at, token_owner, report)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (subject_id, year) DO UPDATE SET
    username = excluded.username,
    username_key = excluded.username_key,
    instance_url = excluded.instance_url,
    gathered_at = excluded.gathered_at,
    token_owner = excluded.token_owner,
    report = excluded.report
`;

/**
 * Ordered by when the report was gathered, because a released username can come to mean somebody
 * else: the name resolves to whoever a run reached under it most recently.
 */
const FIND = `
  SELECT subject_id, year, username, instance_url, gathered_at, token_owner, report
  FROM reports WHERE username_key = ? AND year = ?
  ORDER BY gathered_at DESC LIMIT 1
`;

const LIST = 'SELECT subject_id, year, username FROM reports ORDER BY username_key, year';

/** Newest first: a page offering one report offers the year a reader most likely came for. */
const YEARS = 'SELECT DISTINCT year FROM reports WHERE username_key = ? ORDER BY year DESC';

/** One row per run rather than one per write: a run is kept again every time it gets further. */
const KEEP = `
  INSERT INTO gathers (id, username, year, instance_url, started_at, sets, ended_at, failure)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET
    sets = excluded.sets,
    ended_at = excluded.ended_at,
    failure = excluded.failure
`;

const RUNS = `
  SELECT id, username, year, instance_url, started_at, sets, ended_at, failure
  FROM gathers ORDER BY started_at DESC
`;

type Row = Record<string, unknown>;

/**
 * Normalised on the way in, because `find` orders on this column to resolve a username two people
 * have held, and `runs` to put the run going now on top. A timestamp in any other shape sorts
 * against these lexically rather than chronologically, and answers with the wrong row without
 * saying it did.
 */
const anInstant = (gatheredAt: string): string => {
  const at = new Date(gatheredAt);

  if (Number.isNaN(at.getTime())) {
    throw new Error(`"${gatheredAt}" is not a timestamp, and the store orders reports by one`);
  }
  return at.toISOString();
};

const addressIn = (row: Row): ReportAddress => ({
  subjectId: String(row.subject_id),
  username: String(row.username),
  year: String(row.year),
});

const reportIn = (row: Row): StoredReport => ({
  ...addressIn(row),
  provenance: {
    instanceUrl: String(row.instance_url),
    gatheredAt: String(row.gathered_at),
    tokenOwner: row.token_owner as TokenOwner,
  },
  report: JSON.parse(String(row.report)),
});

const runIn = (row: Row): GatherRun => ({
  id: String(row.id),
  username: String(row.username),
  year: String(row.year),
  instanceUrl: String(row.instance_url),
  startedAt: String(row.started_at),
  sets: Number(row.sets),
  endedAt: row.ended_at === null ? undefined : String(row.ended_at),
  failure: row.failure === null ? undefined : String(row.failure),
});

export const openStore = (path: string = databasePath()): Store => {
  // The directory is not the database's to create, and a server that fails to open one on the
  // first request fails every request after it.
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });

  const database = new DatabaseSync(path);
  // Before the schema, because the first statement to write is the one that creates it.
  database.exec(CONNECTION);
  database.exec(SCHEMA);

  const save = database.prepare(SAVE);
  const find = database.prepare(FIND);
  const list = database.prepare(LIST);
  const years = database.prepare(YEARS);
  const keep = database.prepare(KEEP);
  const runs = database.prepare(RUNS);

  return {
    save: ({ subjectId, year, username, provenance, report }) => {
      save.run(
        subjectId,
        year,
        username,
        usernameKey(username),
        provenance.instanceUrl,
        anInstant(provenance.gatheredAt),
        provenance.tokenOwner,
        JSON.stringify(report),
      );
    },
    find: (subject, year) => {
      const row = find.get(usernameKey(subject), year);

      return row === undefined ? undefined : reportIn(row);
    },
    list: () => list.all().map(addressIn),
    yearsFor: (subject) => years.all(usernameKey(subject)).map((row) => String(row.year)),
    keep: ({ id, username, year, instanceUrl, startedAt, sets, endedAt, failure }) => {
      keep.run(id, username, year, instanceUrl, anInstant(startedAt), sets, endedAt ?? null, failure ?? null);
    },
    runs: () => runs.all().map(runIn),
    close: () => database.close(),
  };
};

let opened: Store | undefined;

/**
 * Opened on the first request that needs one and kept open. One connection for the process: a route
 * that serves a report and a route that takes one are two readers of one store, not two stores.
 */
export const theStore = (): Store => (opened ??= openStore());
