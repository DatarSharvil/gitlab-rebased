import { Client } from 'pg';
import { databaseUrl, openStore, type Provenance, type Store, type StoredReport } from '../serving/store';

export const GATHERED: Provenance = {
  instanceUrl: 'https://gitlab.example.com',
  gatheredAt: '2027-01-02T03:04:05.000Z',
  tokenOwner: 'subject',
};

/** Vitest gives each test file its own module registry, so nothing else holds this one. */
const RUN = crypto.randomUUID().replaceAll('-', '');

let made = 0;

const onTheServer = async (statement: string): Promise<void> => {
  const client = new Client({ connectionString: databaseUrl() });

  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
};

interface OwnSchema {
  /** `options` is what libpq passes the server at startup, and `pg` reads it off the connection string. */
  readonly url: string;
  readonly drop: () => Promise<void>;
}

/** A schema rather than a database, Postgres having no `:memory:`. */
const ownSchema = async (): Promise<OwnSchema> => {
  const name = `rebased_test_${RUN}_${++made}`;
  const url = new URL(databaseUrl());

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

export const storing = async (...reports: StoredReport[]): Promise<Store> => {
  const schema = await ownSchema();
  const store = openStore(schema.url);
  const closing = async (): Promise<void> => {
    await store.close();
    await schema.drop();
  };

  try {
    for (const report of reports) await store.save(report);
  } catch (cause) {
    await closing();
    throw cause;
  }
  return { ...store, close: closing };
};
