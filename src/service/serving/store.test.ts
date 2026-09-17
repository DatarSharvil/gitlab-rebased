import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// The one file outside the store that opens a database. `src/rules/served_reports.test.ts` reads
// the tree without its tests, so this is invisible to the rule keeping that to one module — the
// two rules below are about what a second connection sees, and need one to look.
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { GATHERED, storing } from '../testing/storeDouble';
import { openStore, type ReportStore, type StoredReport, theStore } from './store';

/** A store on a disk rather than in memory: a journal and a second connection need a file. */
const onDisk = (assert: (path: string) => void): void => {
  const directory = mkdtempSync(join(tmpdir(), 'rebased-store-'));

  try {
    assert(join(directory, 'nested', 'reports.db'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
};

const report = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: 'gid://gitlab/User/1',
  username: 'alice',
  year: '2026',
  provenance: GATHERED,
  report: { user_info: { username: 'alice' } },
  ...over,
});

const opened: ReportStore[] = [];

const stored = (...reports: StoredReport[]): ReportStore => {
  const store = storing(...reports);

  opened.push(store);
  return store;
};

afterEach(() => {
  for (const store of opened.splice(0)) store.close();
});

describe('the store the service answers out of', () => {
  it('holds a report for more than one subject and more than one year, and finds each', () => {
    const held = stored(
      report(),
      report({ subjectId: 'gid://gitlab/User/1', year: '2025' }),
      report({ subjectId: 'gid://gitlab/User/2', username: 'bob' }),
    );

    expect(held.find('alice', '2026')?.report).toEqual(report().report);
    expect(held.find('alice', '2025')?.year).toBe('2025');
    expect(held.find('bob', '2026')?.subjectId).toBe('gid://gitlab/User/2');
  });

  // The username is what a URL carries and what the store routes on; the id is what it is keyed by.
  it('finds a subject however the URL spelled the username, and answers in the account’s spelling', () => {
    const found = stored(report({ username: 'Alice' })).find('ALICE', '2026');

    expect(found?.username).toBe('Alice');
  });

  it.each([
    ['a subject it holds no report for', 'carol', '2026'],
    ['a year it holds none of', 'alice', '2019'],
    ['no year at all', 'alice', ''],
    ['one that is not a year', 'alice', 'last'],
  ])('gives nothing for %s, so the service has a miss to answer with', (_case, subject, year) => {
    expect(stored(report()).find(subject, year)).toBeUndefined();
  });

  // The report carries none of this: the instance is what every link on the page follows, and a
  // token that was not the subject's is why the private half of a year is absent from it.
  it('gives back what the run recorded about itself', () => {
    const gathered = { ...GATHERED, tokenOwner: 'other' } as const;

    expect(stored(report({ provenance: gathered })).find('alice', '2026')?.provenance).toEqual(gathered);
  });

  // Keyed on the id, so a subject who renames has one report per year rather than one per name.
  it('moves a renamed subject’s report to the new name rather than keeping both', () => {
    const held = stored(report(), report({ username: 'alison' }));

    expect(held.find('alice', '2026')).toBeUndefined();
    expect(held.find('alison', '2026')?.subjectId).toBe(report().subjectId);
    expect(held.list()).toHaveLength(1);
  });

  it('replaces a year’s report when it is gathered again', () => {
    const held = stored(report(), report({ report: { user_info: { username: 'alice' }, issues: [] } }));

    expect(held.find('alice', '2026')?.report).toEqual({ user_info: { username: 'alice' }, issues: [] });
    expect(held.list()).toHaveLength(1);
  });

  // A username can be released and re-registered, so one name can be two people. Whoever holds it
  // now is whoever a run reached most recently under it.
  it('resolves a released username to the report gathered most recently under it', () => {
    const earlier = { ...GATHERED, gatheredAt: '2027-01-01T00:00:00.000Z' };
    const later = { ...GATHERED, gatheredAt: '2027-06-01T00:00:00.000Z' };
    const held = stored(
      report({ subjectId: 'gid://gitlab/User/2', provenance: later }),
      report({ subjectId: 'gid://gitlab/User/1', provenance: earlier }),
    );

    expect(held.find('alice', '2026')?.subjectId).toBe('gid://gitlab/User/2');
  });

  // That order is lexical, so a timestamp written in another shape would sort against the rest by
  // its first character and hand back the older report.
  it('orders them by when they were gathered, whatever shape the timestamp arrived in', () => {
    const gatheredAt = (at: string) => ({ ...GATHERED, gatheredAt: at });
    const held = stored(
      report({ subjectId: 'gid://gitlab/User/1', provenance: gatheredAt('2027-06-01T00:00:00.000Z') }),
      report({ subjectId: 'gid://gitlab/User/2', provenance: gatheredAt('Fri, 31 Dec 2027 12:00:00 GMT') }),
    );

    expect(held.find('alice', '2026')?.subjectId).toBe('gid://gitlab/User/2');
  });

  it('refuses a gathered-at it could not have ordered them by, rather than storing one', () => {
    expect(() => stored(report({ provenance: { ...GATHERED, gatheredAt: 'last tuesday' } }))).toThrow('not a timestamp'); // prettier-ignore
  });

  // Signing in tells a page a username and no year, so a page offering somebody their own report
  // asks which years there are rather than guessing one and serving a 404.
  it('names the years it holds a subject’s reports of, newest first', () => {
    const held = stored(
      report({ year: '2025' }),
      report({ year: '2026' }),
      report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2024' }),
    );

    expect(held.yearsFor('alice')).toEqual(['2026', '2025']);
    expect(held.yearsFor('bob')).toEqual(['2024']);
  });

  it('names no year for a subject it holds none for, rather than somebody else’s', () => {
    expect(stored(report()).yearsFor('bob')).toEqual([]);
  });

  // The same rule the address resolves under: GitLab resolves a username in any case, and a viewer
  // signs in under whatever spelling their account has.
  it('names them whichever case the subject is asked for in', () => {
    expect(stored(report()).yearsFor('ALICE')).toEqual(['2026']);
  });

  // One name two people have held is one row each, and a reader asking for years wants the years
  // rather than a year per person who has answered at that name.
  it('names a year once however many subjects have held that name', () => {
    const held = stored(report(), report({ subjectId: 'gid://gitlab/User/2' }));

    expect(held.yearsFor('alice')).toEqual(['2026']);
  });

  it('names every report it holds, as the addresses they answer at', () => {
    const held = stored(report(), report({ subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2025' }));

    expect(held.list()).toEqual([
      { subjectId: 'gid://gitlab/User/1', username: 'alice', year: '2026' },
      { subjectId: 'gid://gitlab/User/2', username: 'bob', year: '2025' },
    ]);
  });

  // The whole point of a database rather than a process holding reports: the run that loads one
  // and the server that serves it are two processes, and one of them restarts.
  it('keeps what it was given, so the process that loads a report is not the one that serves it', () => {
    onDisk((path) => {
      const writing = openStore(path);
      writing.save(report());
      writing.close();

      const reading = openStore(path);
      try {
        expect(reading.find('alice', '2026')?.report).toEqual(report().report);
      } finally {
        reading.close();
      }
    });
  });

  // Those two processes overlap, and under the journal SQLite defaults to they exclude each other:
  // a load landing while a request is mid-read fails one of the two, with no timeout to wait out.
  // A held read transaction is what a request is, for as long as it takes to read a megabyte.
  it('takes a report while a request is reading, rather than one of them failing', () => {
    onDisk((path) => {
      const loading = openStore(path);
      const serving = new DatabaseSync(path);

      try {
        loading.save(report());
        serving.exec('BEGIN');
        serving.prepare('SELECT * FROM reports').all();

        expect(() => loading.save(report({ year: '2025' }))).not.toThrow();
      } finally {
        serving.exec('COMMIT');
        serving.close();
        loading.close();
      }
    });
  });

  // The route that serves a report and the route that takes one both need one, and a connection
  // each is a second answer to which reports there are and to whose they are.
  it('is one connection for the process, however many routes ask it for a store', () => {
    onDisk((path) => {
      process.env.REBASED_DATABASE = path;
      const first = theStore();

      try {
        expect(theStore()).toBe(first);
      } finally {
        first.close();
        delete process.env.REBASED_DATABASE;
      }
    });
  });
});
