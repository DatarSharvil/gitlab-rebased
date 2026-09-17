import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import { reportFor } from './reports';
import { openStore, type ReportStore, type StoredReport } from './store';
import { GATHERED, storing } from './store_double';

const SUBJECT = publishedCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);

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
  store = storing(held());
});

afterAll(() => {
  store.close();
  rmSync(directory, { recursive: true, force: true });
});

describe('the report a URL asks for', () => {
  it('is narrowed, so the route is never holding the private records', async () => {
    const served = await reportFor({ subject: SUBJECT, year: YEAR }, store);

    expect(served?.report.run_capabilities.privateWork).toBe(false);
    expect(served?.report.issues.privateIssues).toEqual([]);
    expect(served?.report.user_info).toEqual(publishedCorpus.user_info);
  });

  // No published file carries the instance or the hour, and a page rendered against the build's
  // own would follow whichever instance the service was deployed for.
  it('comes with what the run that wrote it recorded about itself', async () => {
    expect((await reportFor({ subject: SUBJECT, year: YEAR }, store))?.provenance).toEqual(GATHERED);
  });

  it('is nothing for a subject no report is about, so the route has a miss to answer with', async () => {
    expect(await reportFor({ subject: `not-${SUBJECT}`, year: YEAR }, store)).toBeUndefined();
  });

  // A report is stored under the year it is of, so another year finds none. It used to be served
  // under any year: every island filters its records by the year it is handed, and the page that
  // came out was complete, well-formed and empty.
  it.each([
    ['a year no report here is of', '2019'],
    ['no year at all', ''],
    ['one that is not a year', 'last'],
  ])('is nothing for %s, rather than a page with nothing on it', async (_case, year) => {
    expect(await reportFor({ subject: SUBJECT, year }, store)).toBeUndefined();
  });

  // Every rule above passes a store that answers for nobody, and the year rules one that answers
  // for no year either.
  it('came from a store holding that subject, that year, with private work in it', async () => {
    expect(await reportFor({ subject: SUBJECT, year: YEAR }, store)).toBeDefined();
    expect(publishedCorpus.run_capabilities.privateWork).toBe(true);
    expect(publishedCorpus.issues.privateIssues.length).toBeGreaterThan(0);
  });

  // The store keeps a blob, so what comes back out of it is parsed against the schemas the site is
  // built from rather than trusted — an older CLI wrote some of what is in there.
  it('fails, naming which stored report it was, when the stored one does not parse', async () => {
    const wrong = storing(held({ report: { ...publishedCorpus, user_info: ['a-project-path'] } }));

    try {
      await expect(reportFor({ subject: SUBJECT, year: YEAR }, wrong)).rejects.toThrow(`@${SUBJECT} ${YEAR}`);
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

    expect(await reportFor({ subject: 'someone-else', year: YEAR })).toBeDefined();
  });
});
