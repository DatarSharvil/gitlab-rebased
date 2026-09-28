import { Client } from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
import { failureOf } from '../logging/serviceLog';
import { theStoreContract } from '../testing/storeContract';
import { GATHERED, onOneSchema, storing } from '../testing/storeDouble';
import { databaseUrl, type GatherRun, openStore, type Store, type StoredReport, theStore } from './store';

const report = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: 'gid://gitlab/User/1',
  username: 'alice',
  year: '2026',
  provenance: GATHERED,
  report: { user_info: { username: 'alice' } },
  ...over,
});

describe('the connection the store opens', () => {
  const RUNWAY = 'RUNWAY_PG_USER_POSTGRES_PASSWORD_REBASED';

  it('is the one a deployment named, whatever else it was given', () => {
    const named = 'postgres://someone@elsewhere:5432/theirs';

    expect(databaseUrl({ REBASED_DATABASE_URL: named, [RUNWAY]: 'ignored' })).toBe(named);
  });

  it('is built from the password Runway injects where no deployment named one', () => {
    expect(databaseUrl({ [RUNWAY]: 'a-password' })).toBe(
      'postgres://postgres:a-password@localhost:5000/rebased_production',
    );
  });

  it('escapes a password, one holding a slash or an at sign being a different address unescaped', () => {
    expect(databaseUrl({ [RUNWAY]: 'p@ss/w:rd+' })).toBe(
      'postgres://postgres:p%40ss%2Fw%3Ard%2B@localhost:5000/rebased_production',
    );
  });

  it.each([
    ['nothing is set', {}],
    ['both are empty', { REBASED_DATABASE_URL: '', [RUNWAY]: '' }],
  ])('fails naming both variables where %s, rather than opening nothing', (_case, env) => {
    expect(() => databaseUrl(env)).toThrow('REBASED_DATABASE_URL');
    expect(() => databaseUrl(env)).toThrow(RUNWAY);
  });
});

const opened: Store[] = [];

const stored = async (...reports: StoredReport[]): Promise<Store> => {
  const store = await storing(...reports);

  opened.push(store);
  return store;
};

/** A store that gives up on a lock rather than waiting on one, so a wait reads as a failure here. */
const givingUp = (url: string): string => {
  const at = new URL(url);

  at.searchParams.set('options', `${at.searchParams.get('options')} -c lock_timeout=500ms`);
  return at.href;
};

afterEach(async () => {
  for (const store of opened.splice(0)) await store.close();
});

describe('the store the service answers out of', () => {
  theStoreContract(stored);

  it('keeps what it was given, so the process that loads a report is not the one that serves it', async () => {
    await onOneSchema(async (url) => {
      const writing = openStore(url);
      await writing.save(report());
      await writing.close();

      const reading = openStore(url);
      try {
        expect((await reading.find('alice', '2026'))?.report).toEqual(report().report);
      } finally {
        await reading.close();
      }
    });
  });

  it('logs an unreadable stored row without quoting it', async () => {
    await onOneSchema(async (url) => {
      const store = openStore(url);
      const writing = new Client({ connectionString: url });

      await store.save(report());
      await writing.connect();
      try {
        await writing.query(`UPDATE reports SET report = '{"bio": what alice wrote}' WHERE username = 'alice'`);
        const failed: unknown = await store.find('alice', '2026').catch((cause) => cause);
        const logged = JSON.stringify(failureOf(failed));

        expect(failed).toBeInstanceOf(Error);
        expect(logged).not.toContain('what alice');
        expect(logged).not.toContain('bio');
      } finally {
        await writing.end();
        await store.close();
      }
    });
  });

  it('keeps a session through a deploy, the instance that answers for it being a new process', async () => {
    await onOneSchema(async (url) => {
      const before = openStore(url);
      const authorisation = { accessToken: 'a-token', expiresAt: Date.now() + 3_600_000 };
      const reference = await before.open(authorisation);
      await before.close();

      const after = openStore(url);
      try {
        expect(await after.held(reference)).toEqual(authorisation);
      } finally {
        await after.close();
      }
    });
  });

  // What WAL bought under SQLite, which Postgres gives for the lock a `SELECT` takes.
  it('takes a report while a request is reading, and would have waited on one that held the table', async () => {
    await onOneSchema(async (url) => {
      const loading = openStore(givingUp(url));
      const reading = new Client({ connectionString: url });

      await loading.save(report());
      await reading.connect();
      try {
        await reading.query('BEGIN');
        await reading.query('SELECT * FROM reports');

        await expect(loading.save(report({ year: '2025' }))).resolves.toBeUndefined();

        // The other half, so the case above is the guarantee holding and not this reader being blind to it.
        await reading.query('LOCK TABLE reports IN ACCESS EXCLUSIVE MODE');
        await expect(loading.save(report({ year: '2024' }))).rejects.toThrow('lock timeout');
      } finally {
        await reading.query('ROLLBACK');
        await reading.end();
        await loading.close();
      }
    });
  });

  it('is one pool for the process, however many routes ask it for a store', async () => {
    await onOneSchema(async (url) => {
      const given = databaseUrl();
      process.env.REBASED_DATABASE_URL = url;
      const first = theStore();

      try {
        expect(theStore()).toBe(first);
        expect(await first.list()).toEqual([]);
      } finally {
        await first.close();
        process.env.REBASED_DATABASE_URL = given;
      }
    });
  });

  it('refuses to open at all where nothing named a connection, rather than guessing one', () => {
    expect(() => databaseUrl({})).toThrow('REBASED_DATABASE_URL');
  });
});

const run = (over: Partial<GatherRun> = {}): GatherRun => ({
  id: 'the-run',
  username: 'alice',
  year: '2026',
  instanceUrl: 'https://gitlab.example.com',
  startedAt: '2027-01-02T03:04:05.000Z',
  sets: 0,
  ...over,
});

describe('the runs the store holds', () => {
  // A run is minutes, and how far it has got is the only answer there is while it is going.
  it('shows a run filling to a second connection, which is where anything watching one reads it', async () => {
    await onOneSchema(async (url) => {
      const gathering = openStore(url);
      const watching = openStore(url);

      try {
        await gathering.keep(run({ sets: 3 }));
        expect((await watching.runs())[0]?.sets).toBe(3);

        await gathering.keep(run({ sets: 4 }));
        expect((await watching.runs())[0]?.sets).toBe(4);
      } finally {
        await watching.close();
        await gathering.close();
      }
    });
  });
});
