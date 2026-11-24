import { Pool, type PoolClient } from 'pg';
import { usernameKey } from '~/shared/usernames';
import type { GatheredYear } from '~/shared/years';
import type { ArchetypeKey } from '~/web/index/archetype';
import type { Authorisation } from '../authorising/authorisation';
import { theStoreHealth } from '../logging/health';
import { STOP_REASONS, type StopReason } from '../running/stopping';
import { digestOf, SESSION_KEY, type Sealing, theSealing } from '../session/sealing';
import { anInstant, aReference, BOARD_PAGE, boardPagesOf, seasonOf } from './holding';
import type { PublicReport } from './publicReport';

export interface Provenance {
  readonly instanceUrl: string;
  readonly gatheredAt: string;
}

export interface ReportAddress {
  /** A username can be released and re-registered; `user_info.id` cannot. */
  readonly subjectId: string;
  readonly username: string;
  readonly year: string;
}

export interface StoredReport<Report = unknown> extends ReportAddress {
  readonly provenance: Provenance;
  readonly report: Report;
  readonly revealed?: boolean;
}

export interface Pages {
  readonly version: string;
  readonly byPage: Readonly<Record<string, unknown>>;
}

export interface PagesOf extends Pick<ReportAddress, 'subjectId' | 'year'> {
  readonly gatheredAt: string;
}

export interface StoredPage extends ReportAddress {
  readonly provenance: Provenance;
  readonly page?: { readonly version: string; readonly computed: unknown };
}

export interface Stamp {
  readonly username: string;
  readonly gatheredAt: string;
  readonly years: readonly GatheredYear[];
}

export interface GatherRun {
  readonly id: string;
  readonly username: string;
  readonly year: string;
  readonly instanceUrl: string;
  readonly startedAt: string;
  readonly sets: number;
  readonly endedAt?: string;
  readonly failure?: StopReason;
  readonly askedBy?: string;
}

export interface SavedSet {
  readonly username: string;
  readonly year: string;
  readonly set: string;
  readonly records: unknown;
  readonly until: number;
}

export interface Claim {
  readonly at: number;
  readonly staleBefore: number;
  readonly since: number;
  readonly why: StopReason;
  readonly holding: readonly string[];
}

export type Moment = 'signed in' | 'started' | 'published';

export interface BoardScore {
  readonly subjectId: string;
  readonly username: string;
  readonly score: number;
  readonly reachedAt: number;
  readonly archetype: ArchetypeKey | null;
}

export interface RankedRow extends Omit<BoardScore, 'reachedAt'> {
  readonly rank: number;
}

export interface BoardRow extends RankedRow {
  readonly report: Pick<ReportAddress, 'username' | 'year'> | null;
}

export interface BoardPage {
  readonly rows: readonly BoardRow[];
  readonly page: number;
  readonly pages: number;
}

export interface BoardPlace {
  readonly rank: number;
  readonly score: number;
  readonly page: number;
}

export interface BoardAsked {
  readonly page: number;
  readonly search: string;
}

export interface Season {
  readonly signedIn: number;
  readonly started: number;
  readonly published: number;
  readonly takenDown: number;
}

export interface Sessions {
  came(subjectId: string, moment: Moment, at: number): Promise<void>;
  open(authorisation: Authorisation): Promise<string>;
  held(reference: string, now: number): Promise<Authorisation | undefined>;
  end(reference: string, now: number): Promise<Authorisation | undefined>;
  lapse(now: number): Promise<void>;
}

export interface Wiped {
  readonly reports: number;
  readonly gathers: number;
  readonly runSets: number;
  readonly sessions: number;
}

export interface Visited {
  readonly subject: string;
  readonly year: string;
  readonly day: string;
}

export type Measure = 'unfurl' | 'card_fetch' | 'bot' | 'own_visit';

export type Seen = { readonly source: string } | { readonly measure: Measure; readonly class: string };

export interface Counted {
  readonly visits: readonly (Pick<ReportAddress, 'subjectId' | 'year'> & { day: string; source: string; count: number })[]; // biome-ignore format: one row a line
  readonly daily: readonly { day: string; measure: Measure; class: string; count: number }[];
}

export interface Store extends Sessions {
  find(subject: string, year: string): Promise<StoredReport | undefined>;
  pageOf(subject: string, year: string, page: string): Promise<StoredPage | undefined>;
  stampOf(subject: string, year: string): Promise<Stamp | undefined>;
  writeReport(stored: StoredReport<PublicReport>, pages: Pages): Promise<void>;
  savePages(of: PagesOf, pages: Pages): Promise<boolean>;
  yearsFor(subject: string): Promise<GatheredYear[]>;
  list(): Promise<ReportAddress[]>;
  addressesOf(subjectId: string): Promise<(ReportAddress & GatheredYear)[]>;
  reveal(address: Pick<ReportAddress, 'subjectId' | 'year'>): Promise<boolean>;
  takeDown(address: ReportAddress, at?: number): Promise<boolean>;
  forgetRuns(endedBefore: number): Promise<void>;
  keep(run: GatherRun): Promise<void>;
  runs(most: number): Promise<GatherRun[]>;
  beat(runs: readonly string[], at: number): Promise<void>;
  interrupt(runs: readonly string[], at: number, why: StopReason): Promise<void>;
  claimInterrupted(claim: Claim): Promise<GatherRun[]>;
  saveSet(saved: SavedSet, now?: number): Promise<void>;
  setsOf(subject: string, year: string, now: number): Promise<Map<string, unknown>>;
  dropSets(subject: string, year: string): Promise<void>;
  closeSeasons(endedBefore: number): Promise<void>;
  season(season: number): Promise<Season>;
  publishers(season: number): Promise<string[]>;
  count(at: Visited, seen: Seen): Promise<void>;
  counted(): Promise<Counted>;
  bestOf(subjectId: string): Promise<BoardScore | undefined>;
  keepBest(best: BoardScore): Promise<boolean>;
  boardPage(asked: BoardAsked): Promise<BoardPage>;
  boardPlaceOf(subjectId: string): Promise<BoardPlace | undefined>;
  reachable(): Promise<void>;
  wipe(): Promise<Wiped>;
  close(): Promise<void>;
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
    report       text NOT NULL,
    PRIMARY KEY (subject_id, year)
  );
  ALTER TABLE reports DROP COLUMN IF EXISTS token_owner;
  ALTER TABLE reports ADD COLUMN IF NOT EXISTS revealed boolean NOT NULL DEFAULT true;
  CREATE INDEX IF NOT EXISTS reports_by_address ON reports (username_key, year);
  CREATE TABLE IF NOT EXISTS pages (
    subject_id  text NOT NULL,
    year        text NOT NULL,
    page        text NOT NULL,
    gathered_at text NOT NULL,
    version     text NOT NULL,
    data        text NOT NULL,
    PRIMARY KEY (subject_id, year, page),
    FOREIGN KEY (subject_id, year) REFERENCES reports (subject_id, year) ON DELETE CASCADE
  );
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
  ALTER TABLE gathers ADD COLUMN IF NOT EXISTS beat_at bigint;
  ALTER TABLE gathers ADD COLUMN IF NOT EXISTS resume boolean NOT NULL DEFAULT false;
  ALTER TABLE gathers ADD COLUMN IF NOT EXISTS asked_by text;
  CREATE INDEX IF NOT EXISTS gathers_to_resume ON gathers (beat_at) WHERE resume OR ended_at IS NULL;
  CREATE TABLE IF NOT EXISTS run_sets (
    username_key text NOT NULL,
    year         text NOT NULL,
    set_name     text NOT NULL,
    records      text NOT NULL,
    until        bigint NOT NULL,
    PRIMARY KEY (username_key, year, set_name)
  );
  DO $$ BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'sessions' AND column_name = 'access_token'
    ) THEN DROP TABLE sessions;
    END IF;
  END $$;
  CREATE TABLE IF NOT EXISTS sessions (
    reference_digest text NOT NULL PRIMARY KEY,
    sealed_token     text NOT NULL,
    expires_at       bigint NOT NULL
  );
  CREATE TABLE IF NOT EXISTS season_people (
    subject_id   text NOT NULL,
    season       integer NOT NULL,
    signed_in_at bigint,
    started_at   bigint,
    published_at bigint,
    PRIMARY KEY (subject_id, season)
  );
  CREATE TABLE IF NOT EXISTS season_counts (
    season     integer NOT NULL PRIMARY KEY,
    signed_in  integer NOT NULL DEFAULT 0,
    started    integer NOT NULL DEFAULT 0,
    published  integer NOT NULL DEFAULT 0,
    taken_down integer NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS page_visits (
    subject_id text NOT NULL,
    year       text NOT NULL,
    day        text NOT NULL,
    source     text NOT NULL,
    count      bigint NOT NULL,
    PRIMARY KEY (subject_id, year, day, source),
    FOREIGN KEY (subject_id, year) REFERENCES reports (subject_id, year) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS daily_counts (
    day     text NOT NULL,
    measure text NOT NULL,
    class   text NOT NULL,
    count   bigint NOT NULL,
    PRIMARY KEY (day, measure, class)
  );
  CREATE TABLE IF NOT EXISTS bug_run_board (
    subject_id   text NOT NULL PRIMARY KEY,
    username     text NOT NULL,
    username_key text NOT NULL,
    score        integer NOT NULL,
    reached_at   bigint NOT NULL,
    archetype    text
  );
  CREATE INDEX IF NOT EXISTS bug_run_board_by_rank ON bug_run_board (score DESC, reached_at, subject_id COLLATE "C");
`;

const SAVE = `
  INSERT INTO reports (subject_id, year, username, username_key, instance_url, gathered_at, report, revealed)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (subject_id, year) DO UPDATE SET
    username = excluded.username,
    username_key = excluded.username_key,
    instance_url = excluded.instance_url,
    gathered_at = excluded.gathered_at,
    report = excluded.report,
    revealed = reports.revealed OR excluded.revealed
`;

const DROP_PAGES = 'DELETE FROM pages WHERE subject_id = $1 AND year = $2';

const SAVE_PAGES = `
  INSERT INTO pages (subject_id, year, page, gathered_at, version, data)
  SELECT $1, $2, page, $3, $4, data FROM unnest($5::text[], $6::text[]) AS computed (page, data)
`;

/** Locks the row, so a report stored meanwhile waits for these pages and then drops them. */
const STANDS = `
  SELECT 1 FROM reports
  WHERE subject_id = $1 AND year = $2 AND gathered_at = $3
  FOR UPDATE
`;

const PAGE_OF = `
  SELECT r.subject_id, r.year, r.username, r.instance_url, r.gathered_at, p.version, p.data
  FROM reports r LEFT JOIN pages p ON p.subject_id = r.subject_id AND p.year = r.year AND p.page = $3
    AND p.gathered_at = r.gathered_at
  WHERE r.username_key = $1 AND r.year = $2 AND r.revealed
  ORDER BY r.gathered_at DESC LIMIT 1
`;

const FIND = `
  SELECT subject_id, year, username, instance_url, gathered_at, report
  FROM reports WHERE username_key = $1 AND year = $2 AND revealed
  ORDER BY gathered_at DESC LIMIT 1
`;

const HELD_YEARS = `
  SELECT DISTINCT ON (year) year, gathered_at FROM reports WHERE username_key = $1 AND revealed
  ORDER BY year DESC, gathered_at DESC
`;

const STAMP = `
  SELECT username, gathered_at,
    (SELECT json_agg(held ORDER BY year DESC) FROM (${HELD_YEARS}) held) AS years
  FROM reports WHERE username_key = $1 AND year = $2 AND revealed
  ORDER BY gathered_at DESC LIMIT 1
`;

const LIST = 'SELECT subject_id, year, username FROM reports ORDER BY username_key, year';

const ADDRESSES_OF = `
  SELECT subject_id, year, username, gathered_at FROM reports WHERE subject_id = $1 AND revealed ORDER BY year DESC
`;

const REVEAL = 'UPDATE reports SET revealed = true WHERE subject_id = $1 AND year = $2 AND NOT revealed';

/** One statement, so Postgres takes every row or none. */
const TAKE_DOWN = `
  WITH taken AS (DELETE FROM reports WHERE subject_id = $1 AND year = $2 RETURNING 1),
  sets AS (DELETE FROM run_sets WHERE username_key = $3 AND year = $2),
  runs AS (DELETE FROM gathers WHERE lower(username) = $3 AND year = $2),
  people AS (DELETE FROM season_people WHERE subject_id = $1 AND EXISTS (SELECT 1 FROM taken)),
  counted AS (
    INSERT INTO season_counts (season, taken_down) SELECT $4, 1 FROM taken
    ON CONFLICT (season) DO UPDATE SET taken_down = season_counts.taken_down + 1
  )
  SELECT count(*) AS taken FROM taken
`;

const FORGET_RUNS = 'DELETE FROM gathers WHERE COALESCE(ended_at, started_at) < $1';

const KEEP = `
  INSERT INTO gathers (id, username, year, instance_url, started_at, sets, ended_at, failure, asked_by)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  ON CONFLICT (id) DO UPDATE SET
    sets = excluded.sets,
    ended_at = excluded.ended_at,
    failure = excluded.failure,
    asked_by = COALESCE(gathers.asked_by, excluded.asked_by)
`;

const OPEN = 'INSERT INTO sessions (reference_digest, sealed_token, expires_at) VALUES ($1, $2, $3)';

const LAPSED = 'DELETE FROM sessions WHERE expires_at <= $1';

const HELD = 'SELECT sealed_token, expires_at FROM sessions WHERE reference_digest = $1 AND expires_at > $2';

const END = `
  WITH ended AS (DELETE FROM sessions WHERE reference_digest = $1 RETURNING sealed_token, expires_at)
  SELECT sealed_token, expires_at FROM ended WHERE expires_at > $2
`;

const BEAT = 'UPDATE gathers SET beat_at = $2 WHERE id = ANY($1)';

const INTERRUPT = `
  UPDATE gathers SET ended_at = $2, failure = $3, beat_at = $4, resume = true WHERE id = ANY($1) AND ended_at IS NULL
`;

/** Postgres re-reads a row another transaction updated first, so two claimants never both hand back one run. */
const CLAIM = `
  UPDATE gathers g SET resume = false, ended_at = COALESCE(g.ended_at, $1), failure = COALESCE(g.failure, $2)
  WHERE g.beat_at > $3 AND (g.resume OR (g.ended_at IS NULL AND g.beat_at < $4)) AND NOT g.id = ANY($5)
    AND NOT EXISTS (
      SELECT 1 FROM gathers n
      WHERE lower(n.username) = lower(g.username) AND n.year = g.year AND n.started_at > g.started_at
    )
    AND NOT EXISTS (
      SELECT 1 FROM reports r WHERE r.username_key = lower(g.username) AND r.year = g.year AND r.gathered_at > g.started_at
    )
  RETURNING g.id, g.username, g.year, g.instance_url, g.started_at, g.sets, g.ended_at, g.failure, g.asked_by
`;

const SAVE_SET = `
  INSERT INTO run_sets (username_key, year, set_name, records, until) VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (username_key, year, set_name) DO UPDATE SET records = excluded.records, until = excluded.until
`;

const LAPSED_SETS = 'DELETE FROM run_sets WHERE until <= $1';

const SETS_OF = 'SELECT set_name, records FROM run_sets WHERE username_key = $1 AND year = $2';

const DROP_SETS = 'DELETE FROM run_sets WHERE username_key = $1 AND year = $2';

const cameAt = (column: string): string => `
  INSERT INTO season_people (subject_id, season, ${column}) VALUES ($1, $2, $3)
  ON CONFLICT (subject_id, season) DO UPDATE SET ${column} = COALESCE(season_people.${column}, excluded.${column})
`;

const CAME: Record<Moment, string> = {
  'signed in': cameAt('signed_in_at'),
  started: cameAt('started_at'),
  published: cameAt('published_at'),
};

const SEASON = `
  SELECT count(p.signed_in_at) + COALESCE(max(c.signed_in), 0) AS signed_in,
    count(p.started_at) + COALESCE(max(c.started), 0) AS started,
    count(p.published_at) + COALESCE(max(c.published), 0) AS published,
    COALESCE(max(c.taken_down), 0) AS taken_down
  FROM (SELECT $1::integer AS season) s
  LEFT JOIN season_people p ON p.season = s.season
  LEFT JOIN season_counts c ON c.season = s.season
`;

const PUBLISHERS = `
  SELECT DISTINCT ON (r.subject_id) r.username_key AS username
  FROM season_people p JOIN reports r ON r.subject_id = p.subject_id
  WHERE p.season = $1 AND p.published_at IS NOT NULL
  ORDER BY r.subject_id, r.gathered_at DESC
`;

const CLOSE_SEASONS = `
  WITH closed AS (DELETE FROM season_people WHERE season < $1 RETURNING season, signed_in_at, started_at, published_at)
  INSERT INTO season_counts (season, signed_in, started, published)
  SELECT season, count(signed_in_at), count(started_at), count(published_at) FROM closed GROUP BY season
  ON CONFLICT (season) DO UPDATE SET
    signed_in = season_counts.signed_in + excluded.signed_in,
    started = season_counts.started + excluded.started,
    published = season_counts.published + excluded.published
`;

/** Postgres holds a take-down until this commits, so the cascade deletes the row rather than its key failing. */
const VISIT = `
  INSERT INTO page_visits (subject_id, year, day, source, count)
  SELECT subject_id, year, $3, $4, 1 FROM (
    SELECT subject_id, year FROM reports WHERE username_key = $1 AND year = $2 AND revealed
    ORDER BY gathered_at DESC LIMIT 1 FOR KEY SHARE
  ) newest
  ON CONFLICT (subject_id, year, day, source) DO UPDATE SET count = page_visits.count + 1
`;

const SIGHTING = `
  INSERT INTO daily_counts (day, measure, class, count) VALUES ($1, $2, $3, 1)
  ON CONFLICT (day, measure, class) DO UPDATE SET count = daily_counts.count + 1
`;

const VISITS = `
  SELECT subject_id AS "subjectId", year, day, source, count::int AS count
  FROM page_visits ORDER BY subject_id, year, day, source
`;

const DAILY = 'SELECT day, measure, class, count::int AS count FROM daily_counts ORDER BY day, measure, class';

const BEST_OF = 'SELECT subject_id, username, score, reached_at, archetype FROM bug_run_board WHERE subject_id = $1';

const KEEP_BEST = `
  INSERT INTO bug_run_board (subject_id, username, username_key, score, reached_at, archetype)
  VALUES ($1, $2, $3, $4, $5, $6)
  ON CONFLICT (subject_id) DO UPDATE SET
    username = excluded.username,
    username_key = excluded.username_key,
    score = excluded.score,
    reached_at = excluded.reached_at,
    archetype = excluded.archetype
  WHERE excluded.score > bug_run_board.score
`;

const BOARD_PAGE_AT = `
  WITH ranked AS (
    SELECT subject_id, username, username_key, score, reached_at, archetype,
      rank() OVER (ORDER BY score DESC)::int AS rank
    FROM bug_run_board
  ), found AS (
    SELECT *, count(*) OVER ()::int AS total FROM ranked WHERE strpos(username_key, $1) > 0
  )
  SELECT f.subject_id, f.username, f.score, f.archetype, f.rank, f.total,
    newest.username AS report_username, newest.year AS report_year
  FROM found f LEFT JOIN LATERAL (
    SELECT username, year FROM reports WHERE subject_id = f.subject_id AND revealed ORDER BY year DESC LIMIT 1
  ) newest ON true
  ORDER BY f.score DESC, f.reached_at, f.subject_id COLLATE "C"
  LIMIT ${BOARD_PAGE}
  OFFSET ${BOARD_PAGE} * LEAST($2::int - 1, GREATEST((SELECT count(*) FROM found) - 1, 0) / ${BOARD_PAGE})
`;

const BOARD_PLACE_OF = `
  WITH ranked AS (
    SELECT subject_id, score, rank() OVER (ORDER BY score DESC)::int AS rank,
      row_number() OVER (ORDER BY score DESC, reached_at, subject_id COLLATE "C")::int AS position
    FROM bug_run_board
  )
  SELECT rank, score, position FROM ranked WHERE subject_id = $1
`;

const REACHABLE = 'SELECT 1';

const WIPED = ['reports', 'gathers', 'run_sets', 'sessions'] as const;

const RUNS = `
  SELECT id, username, year, instance_url, started_at, sets, ended_at, failure, asked_by
  FROM gathers ORDER BY started_at DESC LIMIT $1
`;

type Row = Record<string, unknown>;

const addressIn = (row: Row): ReportAddress => ({
  subjectId: String(row.subject_id),
  username: String(row.username),
  year: String(row.year),
});

/** V8 quotes the text it failed on in a `SyntaxError`. */
const parsed = (held: unknown, what: string): unknown => {
  try {
    return JSON.parse(String(held));
  } catch {
    throw new Error(`A stored ${what} is not JSON`);
  }
};

const provenanceIn = (row: Row): Provenance => ({
  instanceUrl: String(row.instance_url),
  gatheredAt: String(row.gathered_at),
});

const pageIn = (row: Row): StoredPage => ({
  ...addressIn(row),
  provenance: provenanceIn(row),
  page: row.version === null ? undefined : { version: String(row.version), computed: parsed(row.data, 'page') },
});

const reportIn = (row: Row): StoredReport => ({
  ...addressIn(row),
  provenance: provenanceIn(row),
  report: parsed(row.report, 'report'),
});

const heldYearIn = (row: Row): GatheredYear => ({ year: String(row.year), gatheredAt: String(row.gathered_at) });

const stampIn = (row: Row): Stamp => ({
  username: String(row.username),
  gatheredAt: String(row.gathered_at),
  years: (row.years as Row[]).map(heldYearIn),
});

const runIn = (row: Row): GatherRun => ({
  id: String(row.id),
  username: String(row.username),
  year: String(row.year),
  instanceUrl: String(row.instance_url),
  startedAt: String(row.started_at),
  sets: Number(row.sets),
  endedAt: row.ended_at === null ? undefined : String(row.ended_at),
  failure: row.failure === null ? undefined : (STOP_REASONS.find((reason) => reason === row.failure) ?? 'other'),
  askedBy: row.asked_by === null ? undefined : String(row.asked_by),
});

const archetypeIn = (row: Row): ArchetypeKey | null =>
  row.archetype === null ? null : (String(row.archetype) as ArchetypeKey);

const scoredIn = (row: Row): Omit<BoardScore, 'reachedAt'> => ({
  subjectId: String(row.subject_id),
  username: String(row.username),
  score: Number(row.score),
  archetype: archetypeIn(row),
});

const bestIn = (row: Row): BoardScore => ({ ...scoredIn(row), reachedAt: Number(row.reached_at) });

const boardRowIn = (row: Row): BoardRow => ({
  ...scoredIn(row),
  rank: Number(row.rank),
  report: row.report_year === null ? null : { username: String(row.report_username), year: String(row.report_year) },
});

const authorisationIn = (
  row: Row | undefined,
  digest: string,
  sealing: Sealing | undefined,
): Authorisation | undefined => {
  if (row === undefined || sealing === undefined) return undefined;
  const accessToken = sealing.opened(String(row.sealed_token), digest);

  return accessToken === undefined ? undefined : { accessToken, expiresAt: Number(row.expires_at) };
};

/** Where it tried, and never the string it tried with: that one carries a password. */
const hostIn = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return 'the address it names';
  }
};

/** A host that answered nothing reaches here as an `AggregateError` carrying no message of its own. */
const whyNot = (url: string, cause: unknown): Error => {
  if (cause instanceof Error && cause.message !== '') return cause;
  const code = (cause as { code?: string } | null)?.code;

  return new Error(`No store at ${hostIn(url)}${code === undefined ? '' : `: ${code}`}`, { cause });
};

const inATransaction = async <T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const done = await work(client);

    await client.query('COMMIT');
    return done;
  } catch (cause) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw cause;
  } finally {
    client.release();
  }
};

const pagesIn = async (client: PoolClient, of: PagesOf, { version, byPage }: Pages): Promise<void> => {
  const computed = Object.entries(byPage);

  await client.query(DROP_PAGES, [of.subjectId, of.year]);
  await client.query(SAVE_PAGES, [
    of.subjectId,
    of.year,
    anInstant(of.gatheredAt, 'reports'),
    version,
    computed.map(([page]) => page),
    computed.map(([, data]) => JSON.stringify(data)),
  ]);
};

const wipedIn = (pool: Pool): Promise<Wiped> =>
  inATransaction(pool, async (client) => {
    const counted: number[] = [];

    for (const table of WIPED) counted.push((await client.query(`DELETE FROM ${table}`)).rowCount ?? 0);

    const [reports, gathers, runSets, sessions] = counted;

    return { reports, gathers, runSets, sessions };
  });

const schemaIn = (pool: Pool): Promise<void> =>
  inATransaction(pool, async (client) => {
    await client.query(TAKE_THE_SCHEMA_LOCK);
    await client.query(SCHEMA);
  });

export const openStore = (url: string = databaseUrl(), sealing: () => Sealing | undefined = theSealing): Store => {
  const pool = new Pool({ connectionString: url });
  // A Postgres restart drops every idle client, and an EventEmitter with no 'error' listener throws.
  pool.on('error', (cause) => theStoreHealth.failed(cause));

  let ready: Promise<void> | undefined;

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

  const transacted = async <T>(work: (client: PoolClient) => Promise<T>): Promise<T> => {
    await prepared();
    return inATransaction(pool, work);
  };

  return {
    writeReport: ({ subjectId, year, username, provenance, report, revealed = true }, pages) =>
      transacted(async (client) => {
        const gatheredAt = anInstant(provenance.gatheredAt, 'reports');
        const values = [subjectId, year, username, usernameKey(username), provenance.instanceUrl, gatheredAt];

        await client.query(SAVE, [...values, JSON.stringify(report), revealed]);
        await pagesIn(client, { subjectId, year, gatheredAt }, pages);
      }),
    savePages: (of, pages) =>
      transacted(async (client) => {
        const { rowCount } = await client.query(STANDS, [of.subjectId, of.year, anInstant(of.gatheredAt, 'reports')]);

        if (rowCount === 0) return false;
        await pagesIn(client, of, pages);
        return true;
      }),
    find: async (subject, year) => {
      const [row] = await asked(FIND, [usernameKey(subject), year]);

      return row === undefined ? undefined : reportIn(row);
    },
    pageOf: async (subject, year, page) => {
      const [row] = await asked(PAGE_OF, [usernameKey(subject), year, page]);

      return row === undefined ? undefined : pageIn(row);
    },
    stampOf: async (subject, year) => {
      const [row] = await asked(STAMP, [usernameKey(subject), year]);

      return row === undefined ? undefined : stampIn(row);
    },
    list: async () => (await asked(LIST)).map(addressIn),
    yearsFor: async (subject) => (await asked(HELD_YEARS, [usernameKey(subject)])).map(heldYearIn),
    addressesOf: async (subjectId) =>
      (await asked(ADDRESSES_OF, [subjectId])).map((row) => ({ ...addressIn(row), ...heldYearIn(row) })),
    reveal: async ({ subjectId, year }) => {
      await prepared();
      return ((await pool.query(REVEAL, [subjectId, year])).rowCount ?? 0) > 0;
    },
    takeDown: async ({ subjectId, username, year }, at = Date.now()) => {
      const [row] = await asked(TAKE_DOWN, [subjectId, year, usernameKey(username), seasonOf(at)]);

      return Number(row?.taken) > 0;
    },
    forgetRuns: async (endedBefore) => void (await asked(FORGET_RUNS, [new Date(endedBefore).toISOString()])),
    keep: async ({ id, username, year, instanceUrl, startedAt, sets, endedAt, failure, askedBy }) => {
      await asked(KEEP, [
        id,
        username,
        year,
        instanceUrl,
        anInstant(startedAt, 'runs'),
        sets,
        endedAt ?? null,
        failure ?? null,
        askedBy ?? null,
      ]);
    },
    runs: async (most) => (await asked(RUNS, [most])).map(runIn),
    beat: async (runs, at) => void (await asked(BEAT, [runs, at])),
    interrupt: async (runs, at, why) => void (await asked(INTERRUPT, [runs, new Date(at).toISOString(), why, at])),
    claimInterrupted: async ({ at, staleBefore, since, why, holding }) =>
      (await asked(CLAIM, [new Date(at).toISOString(), why, since, staleBefore, holding])).map(runIn),
    saveSet: async ({ username, year, set, records, until }, now = Date.now()) => {
      await asked(LAPSED_SETS, [now]);
      await asked(SAVE_SET, [usernameKey(username), year, set, JSON.stringify(records), until]);
    },
    setsOf: async (subject, year, now) => {
      await asked(LAPSED_SETS, [now]);
      const rows = await asked(SETS_OF, [usernameKey(subject), year]);

      return new Map(rows.map((row) => [String(row.set_name), JSON.parse(String(row.records))]));
    },
    dropSets: async (subject, year) => void (await asked(DROP_SETS, [usernameKey(subject), year])),
    came: async (subjectId, moment, at) => {
      await asked(CAME[moment], [subjectId, seasonOf(at), at]).catch((cause: unknown) => theStoreHealth.failed(cause));
    },
    closeSeasons: async (endedBefore) => void (await asked(CLOSE_SEASONS, [seasonOf(endedBefore)])),
    season: async (season) => {
      const [row] = await asked(SEASON, [season]);

      return {
        signedIn: Number(row?.signed_in),
        started: Number(row?.started),
        published: Number(row?.published),
        takenDown: Number(row?.taken_down),
      };
    },
    publishers: async (season) => (await asked(PUBLISHERS, [season])).map((row) => String(row.username)),
    open: async ({ accessToken, expiresAt }) => {
      const sealer = sealing();

      if (sealer === undefined) throw new Error(`No session is opened without ${SESSION_KEY} to seal it under`);
      const reference = aReference();
      const digest = digestOf(reference);

      await asked(OPEN, [digest, sealer.seal(accessToken, digest), expiresAt]);
      return reference;
    },
    held: async (reference, now) => {
      const digest = digestOf(reference);
      const [row] = await asked(HELD, [digest, now]);

      return authorisationIn(row, digest, sealing());
    },
    end: async (reference, now) => {
      const digest = digestOf(reference);
      const [row] = await asked(END, [digest, now]);

      return authorisationIn(row, digest, sealing());
    },
    lapse: async (now) => void (await asked(LAPSED, [now])),
    count: async ({ subject, year, day }, seen) => {
      if ('measure' in seen) await asked(SIGHTING, [day, seen.measure, seen.class]);
      else await asked(VISIT, [usernameKey(subject), year, day, seen.source]);
    },
    counted: async () => ({
      visits: (await asked(VISITS)) as unknown as Counted['visits'],
      daily: (await asked(DAILY)) as unknown as Counted['daily'],
    }),
    bestOf: async (subjectId) => {
      const [row] = await asked(BEST_OF, [subjectId]);

      return row === undefined ? undefined : bestIn(row);
    },
    keepBest: async ({ subjectId, username, score, reachedAt, archetype }) => {
      await prepared();
      const values = [subjectId, username, usernameKey(username), score, reachedAt, archetype];

      return ((await pool.query(KEEP_BEST, values)).rowCount ?? 0) > 0;
    },
    boardPage: async ({ page, search }) => {
      const rows = await asked(BOARD_PAGE_AT, [usernameKey(search), page]);
      const pages = boardPagesOf(Number(rows[0]?.total ?? 0));

      return { rows: rows.map(boardRowIn), page: Math.min(page, pages), pages };
    },
    boardPlaceOf: async (subjectId) => {
      const [row] = await asked(BOARD_PLACE_OF, [subjectId]);

      return row && { rank: Number(row.rank), score: Number(row.score), page: boardPagesOf(Number(row.position)) };
    },
    reachable: async () => void (await asked(REACHABLE)),
    wipe: async () => {
      await prepared();
      return wipedIn(pool);
    },
    close: () => pool.end(),
  };
};

let opened: Store | undefined;

export const theStore = (): Store => (opened ??= openStore());
