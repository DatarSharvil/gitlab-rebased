import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import { GATHERED, storing } from '../testing/storeDouble';
import { reportFor } from './reports';
import { openStore, type ReportStore, type StoredReport } from './store';
import { accountIn, type Viewing } from './viewing';

const SUBJECT = publishedCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);

/** The account the report is about, as the instance it was gathered from would answer for it. */
const THE_SUBJECT_ACCOUNT = accountIn(publishedCorpus.user_info.id) ?? 0;

/** A second report, of somebody the subject is not, so a page about another person is one to ask for. */
const ANOTHER_SUBJECT = 'rebased-someone-else';
const anotherCorpus: PublishedData = {
  ...publishedCorpus,
  user_info: {
    ...publishedCorpus.user_info,
    id: `gid://gitlab/User/${THE_SUBJECT_ACCOUNT + 1}`,
    username: ANOTHER_SUBJECT,
  },
};

const readingIt = (account: number): Viewing => ({
  instanceUrl: GATHERED.instanceUrl,
  viewer: { id: account, username: 'whoever-the-cookie-cannot-say', name: 'Whoever', avatarUrl: null },
});

const held = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: publishedCorpus.user_info.id,
  username: SUBJECT,
  year: YEAR,
  provenance: GATHERED,
  report: publishedCorpus,
  ...over,
});

let directory = '';
let store: ReportStore;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'rebased-reports-'));
  // Set before the first call, because the store a route gets is opened once and kept.
  process.env.REBASED_DATABASE = join(directory, 'reports.db');
  store = storing(
    held(),
    held({ subjectId: anotherCorpus.user_info.id, username: ANOTHER_SUBJECT, report: anotherCorpus }),
  );
});

afterAll(() => {
  store.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('the report a URL asks for', () => {
  it('is narrowed, so the route is never holding the private records', async () => {
    const served = await reportFor({ subject: SUBJECT, year: YEAR }, undefined, store);

    expect(served?.report.run_capabilities.privateWork).toBe(false);
    expect(served?.report.issues.privateIssues).toEqual([]);
    expect(served?.report.user_info).toEqual(publishedCorpus.user_info);
  });

  // The four cells this slice is about, at the one place that chooses between the two projections.
  // Three of them are the open form; the fourth is somebody's own year, and the one that would be
  // an incident is the third — signed in, on a page about somebody else.
  it.each([
    ['signed out, on their own page', undefined, SUBJECT, false],
    ['signed out, on somebody else’s', undefined, ANOTHER_SUBJECT, false],
    ['signed in, on somebody else’s page', readingIt(THE_SUBJECT_ACCOUNT), ANOTHER_SUBJECT, false],
    ['signed in as the subject, on their own page', readingIt(THE_SUBJECT_ACCOUNT), SUBJECT, true],
  ])('is %s', async (_case, looking, subject, whole) => {
    const served = await reportFor({ subject, year: YEAR }, looking, store);

    expect(served?.report.run_capabilities.privateWork).toBe(whole);
    expect((served?.report.issues.privateIssues ?? []).length > 0).toBe(whole);
    expect(served?.theirOwn).toBe(whole);
  });

  // No published file carries the instance or the hour, and a page rendered against the build's
  // own would follow whichever instance the service was deployed for.
  it('comes with what the run that wrote it recorded about itself', async () => {
    expect((await reportFor({ subject: SUBJECT, year: YEAR }, undefined, store))?.provenance).toEqual(GATHERED);
  });

  // Every island filters its records by the year it is handed, so the year is what the page is of
  // rather than a label on it. Asked of a store that answers with a row of another year, the one
  // below being keyed on the year: nothing it can answer with would disagree with what was asked,
  // and a page rendered under a year its report is not of is complete, well-formed and empty.
  it('comes with the year it was found under rather than the year the path asked for', async () => {
    const answeringWithAnother: ReportStore = { ...store, find: (asked) => store.find(asked, YEAR) };
    const served = await reportFor({ subject: SUBJECT, year: '2019' }, undefined, answeringWithAnother);

    expect(served?.year).toBe(YEAR);
  });

  it('is nothing for a subject no report is about, so the route has a miss to answer with', async () => {
    expect(await reportFor({ subject: `not-${SUBJECT}`, year: YEAR }, undefined, store)).toBeUndefined();
  });

  // A report is stored under the year it is of, so another year finds none. It used to be served
  // under any year: every island filters its records by the year it is handed, and the page that
  // came out was complete, well-formed and empty.
  it.each([
    ['a year no report here is of', '2019'],
    ['no year at all', ''],
    ['one that is not a year', 'last'],
  ])('is nothing for %s, rather than a page with nothing on it', async (_case, year) => {
    expect(await reportFor({ subject: SUBJECT, year }, undefined, store)).toBeUndefined();
  });

  // Every rule above passes a store that answers for nobody, and the year rules one that answers
  // for no year either.
  it('came from a store holding that subject, that year, with private work in it', async () => {
    expect(await reportFor({ subject: SUBJECT, year: YEAR }, undefined, store)).toBeDefined();
    expect(publishedCorpus.run_capabilities.privateWork).toBe(true);
    expect(publishedCorpus.issues.privateIssues.length).toBeGreaterThan(0);
  });

  // The store keeps a blob, so what comes back out of it is parsed against the schemas the site is
  // built from rather than trusted — an older CLI wrote some of what is in there.
  it('fails, naming which stored report it was, when the stored one does not parse', async () => {
    const wrong = storing(held({ report: { ...publishedCorpus, user_info: ['a-project-path'] } }));

    try {
      await expect(reportFor({ subject: SUBJECT, year: YEAR }, undefined, wrong)).rejects.toThrow(
        `@${SUBJECT} ${YEAR}`,
      );
    } finally {
      wrong.close();
    }
  });

  // A route passes no store, so the default is the whole of what points the service at one.
  it('comes out of the store on disk where a route asks for none', async () => {
    const onDisk = openStore();

    try {
      onDisk.save(held({ username: 'someone-else' }));
    } finally {
      onDisk.close();
    }

    expect(await reportFor({ subject: 'someone-else', year: YEAR }, undefined)).toBeDefined();
  });
});
