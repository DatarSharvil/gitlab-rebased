import { Client } from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
import { failureOf } from '../logging/serviceLog';
import { theStoreContract } from '../testing/storeContract';
import { GATHERED, onOneSchema, storing } from '../testing/storeDouble';
import { databaseUrl, openStore, type Store, type StoredReport, theStore } from './store';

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

  it('drops the token owner a store opened before recorded, and serves every row it held', async () => {
    await onOneSchema(async (url) => {
      const before = openStore(url);
      const sql = new Client({ connectionString: url });
      const after = openStore(url);

      await before.save(report());
      await before.close();
      await sql.connect();
      try {
        await sql.query(`ALTER TABLE reports ADD COLUMN token_owner text NOT NULL DEFAULT 'subject'`);

        expect((await after.find('alice', '2026'))?.provenance).toEqual(GATHERED);
        await expect(sql.query('SELECT token_owner FROM reports')).rejects.toThrow('does not exist');
      } finally {
        await sql.end();
        await after.close();
      }
    });
  });

  it('drops the private work a store opened before held, and serves every row it held', async () => {
    await onOneSchema(async (url) => {
      const before = openStore(url);
      const sql = new Client({ connectionString: url });
      const after = openStore(url);

      await before.save(report());
      await before.close();
      await sql.connect();
      try {
        await sql.query(`CREATE TABLE private_work (account bigint, year text, part text)`);
        await sql.query(`INSERT INTO private_work VALUES (1, '2026', '{}')`);

        expect((await after.find('alice', '2026'))?.report).toEqual(report().report);
        expect((await sql.query(`SELECT to_regclass('private_work') AS held`)).rows).toEqual([{ held: null }]);
      } finally {
        await sql.end();
        await after.close();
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

  it('hands an interrupted run back to one of two instances claiming it at once, never to both', async () => {
    await onOneSchema(async (url) => {
      const instances = [openStore(url), openStore(url)];
      const runs = Array.from({ length: 20 }, (_, at) => ({ id: `run-${at}`, username: `subject-${at}`, year: '2026', instanceUrl: 'https://gitlab.example.com', startedAt: '2027-01-02T03:04:05.000Z', sets: 0 })); // biome-ignore format: one run a line
      const claim = { at: 2, staleBefore: 2, since: 0, why: 'gone quiet', holding: [] };

      try {
        for (const run of runs) await instances[0].keep(run);
        await instances[0].beat(
          runs.map(({ id }) => id),
          1,
        );
        const [one, other] = await Promise.all(instances.map((store) => store.claimInterrupted(claim)));

        expect([...one, ...other].map(({ id }) => id).sort()).toEqual(runs.map(({ id }) => id).sort());
      } finally {
        await Promise.all(instances.map((store) => store.close()));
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
});
