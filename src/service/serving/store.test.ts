import { Client } from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
import { failureOf } from '../logging/serviceLog';
import { digestOf } from '../session/sealing';
import { NO_PAGES } from '../testing/memoryStore';
import { aSessionKey, sealedUnder } from '../testing/sealingDouble';
import { theStoreContract } from '../testing/storeContract';
import { GATHERED, onOneSchema, rowsOf, storing } from '../testing/storeDouble';
import { databaseUrl, openStore, type Store, type StoredReport, theStore } from './store';

const AUTHORISATION = { accessToken: 'a-token', expiresAt: Date.now() + 3_600_000 };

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
      await writing.write(report(), NO_PAGES);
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

      await store.write(report(), NO_PAGES);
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

  it('takes down a year whose stored row it could no longer read', async () => {
    await onOneSchema(async (url) => {
      const store = openStore(url);

      await store.write(report(), NO_PAGES);
      await rowsOf(url, `UPDATE reports SET report = 'not a report' WHERE username = 'alice'`);
      try {
        await store.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' });
        expect(await rowsOf(url, 'SELECT * FROM reports')).toEqual([]);
      } finally {
        await store.close();
      }
    });
  });

  it('finds a page’s data without reading the report it was computed from', async () => {
    await onOneSchema(async (url) => {
      const store = openStore(url);

      await store.write(report(), { version: 'v1', byPage: { code: { ci: [] } } });
      await rowsOf(url, `UPDATE reports SET report = 'not a report' WHERE username = 'alice'`);
      try {
        expect((await store.pageOf('alice', '2026', 'code'))?.page).toEqual({ version: 'v1', computed: { ci: [] } });
      } finally {
        await store.close();
      }
    });
  });

  it('leaves no page data of a year taken down, nor of a store wiped', async () => {
    await onOneSchema(async (url) => {
      const store = openStore(url);
      const PAGES = { version: 'v1', byPage: { code: { ci: [] } } };

      await store.write(report(), PAGES);
      await store.write(report({ subjectId: 'gid://gitlab/User/2', username: 'bob' }), PAGES);
      try {
        await store.takeDown({ subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' });
        expect(await rowsOf(url, 'SELECT subject_id FROM pages')).toEqual([{ subject_id: 'gid://gitlab/User/2' }]);
        await store.wipe();
        expect(await rowsOf(url, 'SELECT * FROM pages')).toEqual([]);
      } finally {
        await store.close();
      }
    });
  });

  it('keeps a session through a deploy, the instance that answers for it being a new process', async () => {
    await onOneSchema(async (url) => {
      const key = aSessionKey();
      const before = openStore(url, sealedUnder(key));
      const reference = await before.open(AUTHORISATION);
      await before.close();

      const after = openStore(url, sealedUnder(key));
      try {
        expect(await after.held(reference, Date.now())).toEqual(AUTHORISATION);
      } finally {
        await after.close();
      }
    });
  });

  it('holds no token, and no reference a browser could present, that a reader of its table could use', async () => {
    await onOneSchema(async (url) => {
      const store = openStore(url, sealedUnder());

      try {
        const reference = await store.open(AUTHORISATION);
        const rows = JSON.stringify(await rowsOf(url, 'SELECT * FROM sessions'));

        expect(rows).not.toContain(AUTHORISATION.accessToken);
        expect(rows).not.toContain(reference);
        expect(rows).toContain(String(AUTHORISATION.expiresAt));
      } finally {
        await store.close();
      }
    });
  });

  it('answers nothing for a session held under a key since rotated, and hands back no token to revoke', async () => {
    await onOneSchema(async (url) => {
      const before = openStore(url, sealedUnder());
      const reference = await before.open(AUTHORISATION);
      await before.close();

      const rotated = openStore(url, sealedUnder());
      try {
        expect(await rotated.held(reference, Date.now())).toBeUndefined();
        expect(await rotated.end(reference, Date.now())).toBeUndefined();
      } finally {
        await rotated.close();
      }
    });
  });

  it('answers nothing for a session whose sealed token was copied in from another row', async () => {
    await onOneSchema(async (url) => {
      const store = openStore(url, sealedUnder());

      try {
        const theirs = await store.open({ ...AUTHORISATION, accessToken: 'their-token' });
        const mine = await store.open(AUTHORISATION);

        await rowsOf(
          url,
          'UPDATE sessions SET sealed_token = (SELECT sealed_token FROM sessions WHERE reference_digest = $1) WHERE reference_digest = $2',
          [digestOf(theirs), digestOf(mine)],
        );
        expect(await store.held(mine, Date.now())).toBeUndefined();
        expect(await store.held(theirs, Date.now())).toEqual({ ...AUTHORISATION, accessToken: 'their-token' });
      } finally {
        await store.close();
      }
    });
  });

  it('drops a sessions table that held tokens in the clear, rows and all, the first time it is opened', async () => {
    await onOneSchema(async (url) => {
      await rowsOf(url, 'CREATE TABLE sessions (reference text PRIMARY KEY, access_token text NOT NULL, expires_at bigint NOT NULL)'); // biome-ignore format: one statement a line
      await rowsOf(url, `INSERT INTO sessions VALUES ('a-reference', 'a-token', ${AUTHORISATION.expiresAt})`);
      const store = openStore(url, sealedUnder());

      try {
        expect(await store.held('a-reference', Date.now())).toBeUndefined();
        expect(await rowsOf(url, 'SELECT * FROM sessions')).toEqual([]);
        expect(
          await rowsOf(url, "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'sessions' ORDER BY column_name"), // biome-ignore format: one statement a line
        ).toEqual([
          { column_name: 'expires_at' },
          { column_name: 'reference_digest' },
          { column_name: 'sealed_token' },
        ]);
      } finally {
        await store.close();
      }
    });
  });

  it('opens no session without a key to seal it under, naming the variable, and holds none', async () => {
    await onOneSchema(async (url) => {
      const keyless = openStore(url, () => undefined);

      try {
        await expect(keyless.open(AUTHORISATION)).rejects.toThrow('REBASED_SESSION_KEY');
        expect(await keyless.held('a-reference', Date.now())).toBeUndefined();
        expect(await keyless.end('a-reference', Date.now())).toBeUndefined();
      } finally {
        await keyless.close();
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
