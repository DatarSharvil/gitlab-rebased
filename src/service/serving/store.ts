import { Pool } from 'pg';
import { usernameKey } from '~/shared/usernames';
import type { Authorisation } from '../authorising/authorisation';
import { theStoreHealth } from '../logging/health';
import { anInstant, aReference } from './holding';

/** Whose token a run held. A report gathered by anyone but the subject saw their public work alone. */
export const TOKEN_OWNERS = ['subject', 'other'] as const;

export type TokenOwner = (typeof TOKEN_OWNERS)[number];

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
  readonly failure?: string;
}

/** What a route reads a report out of, and nothing else: no route lists them and none reads a run. */
export interface ReportStore {
  /** The report a URL asks for, by the name it spells and the year it names. */
  find(subject: string, year: string): Promise<StoredReport | undefined>;
  save(stored: StoredReport): Promise<void>;
  yearsFor(subject: string): Promise<string[]>;
  close(): Promise<void>;
}

export interface Sessions {
  open(authorisation: Authorisation, now?: number): Promise<string>;
  held(reference: string, now?: number): Promise<Authorisation | undefined>;
  end(reference: string, now?: number): Promise<Authorisation | undefined>;
}

/** One connection string, and so one pool: the reports a route answers out of, and the runs that write them. */
export interface Store extends ReportStore, Sessions {
  /** Every report it holds, as the addresses they answer at. Read by an operator, by no route. */
  list(): Promise<ReportAddress[]>;
  /** A run as it stands: kept when it starts, again as each record set arrives, and once when it ends. */
  keep(run: GatherRun): Promise<void>;
  /** Every run it holds, the most recently started first. */
  runs(): Promise<GatherRun[]>;
  /** Whether it can be reached at all, which is the whole of what a health probe asks. */
  reachable(): Promise<void>;
}

const REBASED_DATABASE_URL = 'REBASED_DATABASE_URL';

const RUNWAY_PASSWORD = 'RUNWAY_PG_USER_POSTGRES_PASSWORD_REBASED';

const RUNWAY_ROLE = 'postgres';
const RUNWAY_PROXY = 'localhost:5000';
const RUNWAY_DATABASE = 'rebased_production';

export const databaseUrl = (env: Record<string, string | undefined> = process.env): string => {
  const given = env[REBASED_DATABASE_URL];

  if (given) return given;

  const password = env[RUNWAY_PASSWORD];

  if (password) {
    return `postgres://${RUNWAY_ROLE}:${encodeURIComponent(password)}@${RUNWAY_PROXY}/${RUNWAY_DATABASE}`;
  }
  throw new Error(
    `No ${REBASED_DATABASE_URL} and no ${RUNWAY_PASSWORD}: the store is a Postgres connection, and a deployment either names one or is linked to a Runway managed instance that names it.`,
  );
};

/** Two processes racing `CREATE TABLE IF NOT EXISTS` fail on a duplicate key in `pg_type`. The
 * number is nothing to Postgres but the same number both times. */
const TAKE_THE_SCHEMA_LOCK = 'SELECT pg_advisory_xact_lock(8211207301184211)';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS reports (
    subject_id   text NOT NULL,
    year         text NOT NULL,
    username     text NOT NULL,
    username_key text NOT NULL,
    instance_url text NOT NULL,
    gathered_at  text NOT NULL,
    token_owner  text NOT NULL,
    report       text NOT NULL,
    PRIMARY KEY (subject_id, year)
  );
  CREATE INDEX IF NOT EXISTS reports_by_address ON reports (username_key, year);
  CREATE TABLE IF NOT EXISTS gathers (
    id           text NOT NULL PRIMARY KEY,
    username     text NOT NULL,
    year         text NOT NULL,
    instance_url text NOT NULL,
    started_at   text NOT NULL,
    sets         integer NOT NULL,
    ended_at     text,
    failure      text
  );
  CREATE TABLE IF NOT EXISTS sessions (
    reference    text NOT NULL PRIMARY KEY,
    access_token text NOT NULL,
    expires_at   bigint NOT NULL
  );
`;

const SAVE = `
  INSERT INTO reports (subject_id, year, username, username_key, instance_url, gathered_at, token_owner, report)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (subject_id, year) DO UPDATE SET
    username = excluded.username,
    username_key = excluded.username_key,
    instance_url = excluded.instance_url,
    gathered_at = excluded.gathered_at,
    token_owner = excluded.token_owner,
    report = excluded.report
`;

const FIND = `
  SELECT subject_id, year, username, instance_url, gathered_at, token_owner, report
  FROM reports WHERE username_key = $1 AND year = $2
  ORDER BY gathered_at DESC LIMIT 1
`;

const LIST = 'SELECT subject_id, year, username FROM reports ORDER BY username_key, year';

/** Newest first: a page offering one report offers the year a reader most likely came for. */
const YEARS = 'SELECT DISTINCT year FROM reports WHERE username_key = $1 ORDER BY year DESC';

/** One row per run rather than one per write: a run is kept again every time it gets further. */
const KEEP = `
  INSERT INTO gathers (id, username, year, instance_url, started_at, sets, ended_at, failure)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (id) DO UPDATE SET
    sets = excluded.sets,
    ended_at = excluded.ended_at,
    failure = excluded.failure
`;

const OPEN = 'INSERT INTO sessions (reference, access_token, expires_at) VALUES ($1, $2, $3)';

const LAPSED = 'DELETE FROM sessions WHERE expires_at <= $1';

const HELD = 'SELECT access_token, expires_at FROM sessions WHERE reference = $1 AND expires_at > $2';

const END = 'DELETE FROM sessions WHERE reference = $1 RETURNING access_token, expires_at';

const REACHABLE = 'SELECT 1';

const RUNS = `
  SELECT id, username, year, instance_url, started_at, sets, ended_at, failure
  FROM gathers ORDER BY started_at DESC
`;

type Row = Record<string, unknown>;

const addressIn = (row: Row): ReportAddress => ({
  subjectId: String(row.subject_id),
  username: String(row.username),
  year: String(row.year),
});

/** V8 quotes the text it failed on in a `SyntaxError`. */
const parsedReport = (row: Row): unknown => {
  try {
    return JSON.parse(String(row.report));
  } catch {
    throw new Error('A stored report is not JSON');
  }
};

const reportIn = (row: Row): StoredReport => ({
  ...addressIn(row),
  provenance: {
    instanceUrl: String(row.instance_url),
    gatheredAt: String(row.gathered_at),
    tokenOwner: row.token_owner as TokenOwner,
  },
  report: parsedReport(row),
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

const authorisationIn = (row: Row): Authorisation => ({
  accessToken: String(row.access_token),
  expiresAt: Number(row.expires_at),
});

/** Where it tried, and never the string it tried with: that one carries a password. */
const hostIn = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return 'the address it names';
  }
};

/** A host that answered nothing reaches here as an `AggregateError` carrying no message of its
 * own, and a command that fails with a blank line has said nothing at all. */
const whyNot = (url: string, cause: unknown): Error => {
  if (cause instanceof Error && cause.message !== '') return cause;
  const code = (cause as { code?: string } | null)?.code;

  return new Error(`No store at ${hostIn(url)}${code === undefined ? '' : `: ${code}`}`, { cause });
};

/** The tables, arriving once however many processes ask for them at once: the second one waits. */
const schemaIn = async (pool: Pool): Promise<void> => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(TAKE_THE_SCHEMA_LOCK);
    await client.query(SCHEMA);
    await client.query('COMMIT');
  } catch (cause) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw cause;
  } finally {
    client.release();
  }
};

export const openStore = (url: string = databaseUrl()): Store => {
  const pool = new Pool({ connectionString: url });
  // A Postgres restart drops every idle client, and an EventEmitter with no 'error' listener throws.
  pool.on('error', (cause) => theStoreHealth.failed(cause));

  let ready: Promise<void> | undefined;

  /** Forgotten again where it failed, so a request after the database is back is not a 500 too. */
  const prepared = (): Promise<void> =>
    (ready ??= schemaIn(pool).catch((cause: unknown) => {
      ready = undefined;
      throw whyNot(url, cause);
    }));

  const asked = async (sql: string, values: unknown[] = []): Promise<Row[]> => {
    await prepared();
    const { rows } = await pool.query<Row>(sql, values);

    return rows;
  };

  return {
    save: async ({ subjectId, year, username, provenance, report }) => {
      await asked(SAVE, [
        subjectId,
        year,
        username,
        usernameKey(username),
        provenance.instanceUrl,
        anInstant(provenance.gatheredAt, 'reports'),
        provenance.tokenOwner,
        JSON.stringify(report),
      ]);
    },
    find: async (subject, year) => {
      const [row] = await asked(FIND, [usernameKey(subject), year]);

      return row === undefined ? undefined : reportIn(row);
    },
    list: async () => (await asked(LIST)).map(addressIn),
    yearsFor: async (subject) => (await asked(YEARS, [usernameKey(subject)])).map((row) => String(row.year)),
    keep: async ({ id, username, year, instanceUrl, startedAt, sets, endedAt, failure }) => {
      await asked(KEEP, [
        id,
        username,
        year,
        instanceUrl,
        anInstant(startedAt, 'runs'),
        sets,
        endedAt ?? null,
        failure ?? null,
      ]);
    },
    runs: async () => (await asked(RUNS)).map(runIn),
    open: async ({ accessToken, expiresAt }, now = Date.now()) => {
      const reference = aReference();

      await asked(LAPSED, [now]);
      await asked(OPEN, [reference, accessToken, expiresAt]);
      return reference;
    },
    held: async (reference, now = Date.now()) => {
      await asked(LAPSED, [now]);
      const [row] = await asked(HELD, [reference, now]);

      return row === undefined ? undefined : authorisationIn(row);
    },
    end: async (reference, now = Date.now()) => {
      await asked(LAPSED, [now]);
      const [row] = await asked(END, [reference]);

      return row === undefined ? undefined : authorisationIn(row);
    },
    // The schema transaction on the first ask, and nothing but a round trip on every one after it.
    reachable: async () => void (await asked(REACHABLE)),
    close: () => pool.end(),
  };
};

let opened: Store | undefined;

export const theStore = (): Store => (opened ??= openStore());
