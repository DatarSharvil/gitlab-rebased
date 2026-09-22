import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PublishedData } from '~/cli/published_data';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import { GATHERED, type OwnSchema, ownSchema, storing } from '../testing/storeDouble';
import { reportFor } from './reports';
import { databaseUrl, type ReportStore, type StoredReport, theStore } from './store';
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
  viewer: { id: account, username: 'whoever-the-cookie-cannot-say', name: 'Whoever', avatarUrl: null, webUrl: null },
});

const held = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: publishedCorpus.user_info.id,
  username: SUBJECT,
  year: YEAR,
  provenance: GATHERED,
  report: publishedCorpus,
  ...over,
});

let schema: OwnSchema;
let store: ReportStore;

/** Pointed elsewhere below, and put back after: a worker runs more than one suite. */
const GIVEN = databaseUrl();

beforeAll(async () => {
  schema = await ownSchema();
  // Set before the first call, because the store a route gets is opened once and kept.
  process.env.REBASED_DATABASE_URL = schema.url;
  store = await storing(
    held(),
    held({ subjectId: anotherCorpus.user_info.id, username: ANOTHER_SUBJECT, report: anotherCorpus }),
  );
});

afterAll(async () => {
  await store.close();
  await theStore().close();
  process.env.REBASED_DATABASE_URL = GIVEN;
  await schema.drop();
});

describe('the report a URL asks for', () => {
  it('is narrowed, so the route is never holding the private records', async () => {
    const served = await reportFor({ subject: SUBJECT, year: YEAR }, undefined, store);

    expect(served?.report.run_capabilities.privateWork).toBe(false);
    expect(served?.report.issues.privateIssues).toEqual([]);
    expect(served?.report.user_info).toEqual(publishedCorpus.user_info);
  });

  it.each([
    ['signed out, on their own page', undefined, SUBJECT, false],
    ['signed out, on somebody else’s', undefined, ANOTHER_SUBJECT, false],
    ['signed in, on somebody else’s page', readingIt(THE_SUBJECT_ACCOUNT), ANOTHER_SUBJECT, false],
    ['signed in as the subject, on their own page', readingIt(THE_SUBJECT_ACCOUNT), SUBJECT, true],
  ])('is %s', async (_case, looking, subject, whole) => {
    const served = await reportFor({ subject, year: YEAR }, looking, store);

    expect(served?.report.run_capabilities.privateWork).toBe(whole);
    expect((served?.report.issues.privateIssues ?? []).length > 0).toBe(whole);
    expect(served?.caching.includes('no-store')).toBe(whole);
  });

  it('comes with what the run that wrote it recorded about itself', async () => {
    expect((await reportFor({ subject: SUBJECT, year: YEAR }, undefined, store))?.provenance).toEqual(GATHERED);
  });

  it('comes with the year it was found under rather than the year the path asked for', async () => {
    const answeringWithAnother: ReportStore = { ...store, find: (asked) => store.find(asked, YEAR) };
    const served = await reportFor({ subject: SUBJECT, year: '2019' }, undefined, answeringWithAnother);

    expect(served?.year).toBe(YEAR);
  });

  it('is nothing for a subject no report is about, so the route has a miss to answer with', async () => {
    expect(await reportFor({ subject: `not-${SUBJECT}`, year: YEAR }, undefined, store)).toBeUndefined();
  });

  it.each([
    ['a year no report here is of', '2019'],
    ['no year at all', ''],
    ['one that is not a year', 'last'],
  ])('is nothing for %s, rather than a page with nothing on it', async (_case, year) => {
    expect(await reportFor({ subject: SUBJECT, year }, undefined, store)).toBeUndefined();
  });

  it('came from a store holding that subject, that year, with private work in it', async () => {
    expect(await reportFor({ subject: SUBJECT, year: YEAR }, undefined, store)).toBeDefined();
    expect(publishedCorpus.run_capabilities.privateWork).toBe(true);
    expect(publishedCorpus.issues.privateIssues.length).toBeGreaterThan(0);
  });

  it('fails, naming which stored report it was, when the stored one does not parse', async () => {
    const wrong = await storing(held({ report: { ...publishedCorpus, user_info: ['a-project-path'] } }));

    try {
      await expect(reportFor({ subject: SUBJECT, year: YEAR }, undefined, wrong)).rejects.toThrow(
        `@${SUBJECT} ${YEAR}`,
      );
    } finally {
      await wrong.close();
    }
  });

  // A route passes no store, so the default is the whole of what points the service at one.
  it('comes out of the connection named to the process where a route asks for none', async () => {
    await theStore().save(held({ username: 'someone-else' }));

    expect(await reportFor({ subject: 'someone-else', year: YEAR }, undefined)).toBeDefined();
  });
});
