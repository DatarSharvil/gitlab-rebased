import { Client } from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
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
  it('holds a report for more than one subject and more than one year, and finds each', async () => {
    const held = await stored(
      report(),
      report({ subjectId: 'gid://gitlab/User/1', year: '2025' }),
      report({ subjectId: 'gid://gitlab/User/2', username: 'bob' }),
    );

    expect((await held.find('alice', '2026'))?.report).toEqual(report().report);
    expect((await held.find('alice', '2025'))?.year).toBe('2025');
    expect((await held.find('bob', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
  });

  // The username is what a URL carries and what the store routes on; the id is what it is keyed by.
  it('finds a subject however the URL spelled the username, and answers in the account’s spelling', async () => {
    const held = await stored(report({ username: 'Alice' }));

    expect((await held.find('ALICE', '2026'))?.username).toBe('Alice');
  });

  it.each([
    ['a subject it holds no report for', 'carol', '2026'],
    ['a year it holds none of', 'alice', '2019'],
    ['no year at all', 'alice', ''],
    ['one that is not a year', 'alice', 'last'],
  ])('gives nothing for %s, so the service has a miss to answer with', async (_case, subject, year) => {
    const held = await stored(report());

    expect(await held.find(subject, year)).toBeUndefined();
  });

  it('gives back what the run recorded about itself', async () => {
    const gathered = { ...GATHERED, tokenOwner: 'other' } as const;
    const held = await stored(report({ provenance: gathered }));

    expect((await held.find('alice', '2026'))?.provenance).toEqual(gathered);
  });

  // Keyed on the id, so a subject who renames has one report per year rather than one per name.
  it('moves a renamed subject’s report to the new name rather than keeping both', async () => {
    const held = await stored(report(), report({ username: 'alison' }));

    expect(await held.find('alice', '2026')).toBeUndefined();
    expect((await held.find('alison', '2026'))?.subjectId).toBe(report().subjectId);
    expect(await held.list()).toHaveLength(1);
  });

  it('replaces a year’s report when it is gathered again', async () => {
    const held = await stored(report(), report({ report: { user_info: { username: 'alice' }, issues: [] } }));

    expect((await held.find('alice', '2026'))?.report).toEqual({ user_info: { username: 'alice' }, issues: [] });
    expect(await held.list()).toHaveLength(1);
  });

  it('resolves a released username to the report gathered most recently under it', async () => {
    const earlier = { ...GATHERED, gatheredAt: '2027-01-01T00:00:00.000Z' };
    const later = { ...GATHERED, gatheredAt: '2027-06-01T00:00:00.000Z' };
    const held = await stored(
      report({ subjectId: 'gid://gitlab/User/2', provenance: later }),
      report({ subjectId: 'gid://gitlab/User/1', provenance: earlier }),
    );

    expect((await held.find('alice', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
  });

  it('orders them by when they were gathered, whatever shape the timestamp arrived in', async () => {
    const gatheredAt = (at: string) => ({ ...GATHERED, gatheredAt: at });
    const held = await stored(
      report({ subjectId: 'gid://gitlab/User/1', provenance: gatheredAt('2027-06-01T00:00:00.000Z') }),
      report({ subjectId: 'gid://gitlab/User/2', provenance: gatheredAt('Fri, 31 Dec 2027 12:00:00 GMT') }),
    );

    expect((await held.find('alice', '2026'))?.subjectId).toBe('gid://gitlab/User/2');
  });

  it('refuses a gathered-at it could not have ordered them by, rather than storing one', async () => {
    await expect(stored(report({ provenance: { ...GATHERED, gatheredAt: 'last tuesday' } }))).rejects.toThrow('not a timestamp'); // prettier-ignore
  });

  it('names the years it holds a subject’s reports of, newest first', async () => {
    const held = await stored(
      report({ year: '2025' }),
      report({ year: '2026' }),
      report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2024' }),
    );

    expect(await held.yearsFor('alice')).toEqual(['2026', '2025']);
    expect(await held.yearsFor('bob')).toEqual(['2024']);
  });

  it('names no year for a subject it holds none for, rather than somebody else’s', async () => {
    const held = await stored(report());

    expect(await held.yearsFor('bob')).toEqual([]);
  });

  it('names them whichever case the subject is asked for in, GitLab resolving a username in any case', async () => {
    const held = await stored(report());

    expect(await held.yearsFor('ALICE')).toEqual(['2026']);
  });

  it('names a year once however many subjects have held that name', async () => {
    const held = await stored(report(), report({ subjectId: 'gid://gitlab/User/2' }));

    expect(await held.yearsFor('alice')).toEqual(['2026']);
  });

  it('names every report it holds, as the addresses they answer at', async () => {
    const held = await stored(report(), report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2025' }));

    expect(await held.list()).toEqual([
      { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' },
      { subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2025' },
    ]);
  });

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

const kept = async (...runs: GatherRun[]): Promise<Store> => {
  const store = await stored();

  for (const one of runs) await store.keep(one);
  return store;
};

describe('the runs the store holds', () => {
  it('holds one per run rather than one per write, however often a run is kept', async () => {
    const held = await kept(run(), run({ sets: 4 }), run({ id: 'another', sets: 1 }));

    expect(await held.runs()).toEqual([run({ sets: 4 }), run({ id: 'another', sets: 1 })]);
  });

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

  it('keeps how a run ended, and says nothing of either for one still going', async () => {
    const ended = { endedAt: '2027-01-02T03:09:05.000Z', failure: 'The instance stopped answering' };
    const held = await kept(run(ended));
    const going = await kept(run());

    expect((await held.runs())[0]).toEqual(run(ended));
    expect((await going.runs())[0]?.endedAt).toBeUndefined();
    expect((await going.runs())[0]?.failure).toBeUndefined();
  });

  it('names them most recently started first, whatever shape the timestamp arrived in', async () => {
    const held = await kept(
      run({ id: 'earlier', startedAt: '2027-01-02T03:04:05.000Z' }),
      run({ id: 'later', startedAt: 'Fri, 31 Dec 2027 12:00:00 GMT' }),
    );

    expect((await held.runs()).map(({ id }) => id)).toEqual(['later', 'earlier']);
  });

  it('refuses a started-at it could not have ordered them by, rather than keeping one', async () => {
    await expect(kept(run({ startedAt: 'last tuesday' }))).rejects.toThrow('not a timestamp');
  });
});
