import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import { reportFor, type Store } from './reports';

const SUBJECT = publishedCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);

let store: Store;

beforeAll(async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rebased-report-'));
  await Promise.all(
    PUBLISHED_FILES.map((file) => writeFile(join(directory, `${file}.json`), JSON.stringify(publishedCorpus[file]))),
  );
  store = { directory, year: YEAR };
});

describe('the report a URL asks for', () => {
  it('is narrowed, so the route is never holding the private records', async () => {
    const served = await reportFor({ subject: SUBJECT, year: YEAR }, store);

    expect(served?.run_capabilities.privateWork).toBe(false);
    expect(served?.issues.privateIssues).toEqual([]);
    expect(served?.user_info).toEqual(publishedCorpus.user_info);
  });

  it('is nothing for a subject no report is about, so the route has a 404 to answer with', async () => {
    expect(await reportFor({ subject: `not-${SUBJECT}`, year: YEAR }, store)).toBeUndefined();
  });

  // The islands filter records by the year they are handed, so the report of another year renders
  // a page that is complete, well-formed and empty. Nothing further down can tell that from a
  // quiet year.
  it.each([
    ['a year the store does not hold', '2019'],
    ['no year at all', ''],
    ['one that is not a year', 'last'],
  ])('is nothing for %s, rather than a page with nothing on it', async (_case, year) => {
    expect(await reportFor({ subject: SUBJECT, year }, store)).toBeUndefined();
  });

  // Every rule above passes a store that answers for nobody, and the year rules pass one that
  // answers for no year either.
  it('came from a store holding that subject, that year, with private work in it', async () => {
    expect(await reportFor({ subject: SUBJECT, year: YEAR }, store)).toBeDefined();
    expect(publishedCorpus.run_capabilities.privateWork).toBe(true);
    expect(publishedCorpus.issues.privateIssues.length).toBeGreaterThan(0);
  });

  // The site's year is inlined at build time and no test runner supplies it, which is what makes
  // this assertable here: a service built without one would 404 every subject and say nothing.
  it('says so when the store cannot tell what year it holds, rather than answering for none', async () => {
    await expect(reportFor({ subject: SUBJECT, year: YEAR })).rejects.toThrow('PUBLIC_GITLAB_YEAR');
  });
});
