import { Client } from 'pg';
import type { PublicReport } from '../serving/publicReport';
import { databaseUrl, openStore, type Provenance, type Store, type StoredReport } from '../serving/store';
import { NO_PAGES } from './memoryStore';
import { sealedUnder } from './sealingDouble';

export const GATHERED: Provenance = {
  instanceUrl: 'https://gitlab.example.com',
  gatheredAt: '2027-01-02T03:04:05.000Z',
};

/** Vitest gives each test file its own module registry, so nothing else holds this one. */
const RUN = crypto.randomUUID().replaceAll('-', '');

let made = 0;

export const rowsOf = async (url: string, sql: string, values: unknown[] = []): Promise<unknown[]> => {
  const client = new Client({ connectionString: url });

  await client.connect();
  try {
    return (await client.query(sql, values)).rows;
  } finally {
    await client.end();
  }
};

export const storeUrl = (env?: Record<string, string | undefined>): string => {
  try {
    return databaseUrl(env);
  } catch (cause) {
    throw new Error(
      'The store tests need a Postgres, and no REBASED_DATABASE_URL names one. Vitest reads it from .env, which a new worktree has none of: `cp .env.example .env`, and start the store with `docker compose up -d postgres`.',
      { cause },
    );
  }
};

const onTheServer = async (statement: string): Promise<void> => void (await rowsOf(storeUrl(), statement));

interface OwnSchema {
  /** `options` is what libpq passes the server at startup, and `pg` reads it off the connection string. */
  readonly url: string;
  readonly drop: () => Promise<void>;
}

/** A schema rather than a database, Postgres having no `:memory:`. */
const ownSchema = async (): Promise<OwnSchema> => {
  const name = `rebased_test_${RUN}_${++made}`;
  const url = new URL(storeUrl());

  url.searchParams.set('options', `-c search_path=${name}`);
  await onTheServer(`CREATE SCHEMA ${name}`);

  return { url: url.href, drop: () => onTheServer(`DROP SCHEMA ${name} CASCADE`) };
};

export const onOneSchema = async (assert: (url: string) => Promise<void>): Promise<void> => {
  const schema = await ownSchema();

  try {
    await assert(schema.url);
  } finally {
    await schema.drop();
  }
};

export const storing = async (...reports: StoredReport<PublicReport>[]): Promise<Store> => {
  const schema = await ownSchema();
  const store = openStore(schema.url, sealedUnder());
  const closing = async (): Promise<void> => {
    await store.close();
    await schema.drop();
  };

  try {
    for (const report of reports) await store.writeReport(report, NO_PAGES);
  } catch (cause) {
    await closing();
    throw cause;
  }
  return { ...store, close: closing };
};
