import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus as corpus, publishedCorpus } from '~/cli/published_data_double';
import { SITE_PAGES } from '~/web/components/sitePages';
import type { PagePath } from '~/web/projections/pageData';
import { failureOf } from '../logging/serviceLog';
import { aStore } from '../testing/memoryStore';
import { GATHERED, onOneSchema, rowsOf } from '../testing/storeDouble';
import { publicReport } from './publicReport';
import { PAGES_VERSION, pagesOf, reportsIn } from './reports';
import { openStore, type StoredReport } from './store';
import { accountIn } from './viewing';

const publicCorpus = publicReport(corpus, 'the public corpus');
const SUBJECT = publicCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);

const THE_SUBJECT_ACCOUNT = accountIn(publicCorpus.user_info.id) ?? 0;

const held = (report: unknown): StoredReport => ({
  subjectId: publicCorpus.user_info.id,
  username: SUBJECT,
  year: YEAR,
  provenance: GATHERED,
  report,
});

describe('a report saved', () => {
  it('is stored at the account it names, with the data of every page', async () => {
    const store = aStore();

    await reportsIn(store).save(publicCorpus, YEAR, GATHERED);

    expect(await store.find(SUBJECT, YEAR)).toEqual(held(publicCorpus));
    expect((await store.pageOf(SUBJECT, YEAR, 'dashboard'))?.page?.version).toBe(PAGES_VERSION);
  });

  it('is refused naming its subject by no account number, and nothing is written', async () => {
    const store = aStore();
    const unnumbered = { ...publicCorpus, user_info: { ...publicCorpus.user_info, id: 'gid://gitlab/User/' } };

    await expect(reportsIn(store).save(unnumbered, YEAR, GATHERED)).rejects.toThrow('no account number');
    expect(await store.list()).toEqual([]);
  });
});

describe('the report a URL asks for', () => {
  it('logs a stored report that fails its schemas without naming its subject', async () => {
    const wrong = aStore(held({ ...publicCorpus, user_info: ['a-project-path'] }));
    const failed: unknown = await reportsIn(wrong)
      .pageFor({ subject: SUBJECT, year: YEAR, page: '' })
      .catch((cause) => cause);
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain(`user_info.json`);
    expect(logged).toContain(YEAR);
    expect(logged).not.toContain(SUBJECT);
    expect(logged).not.toContain(String(THE_SUBJECT_ACCOUNT));
  });

  it('computes every page of a report stored before reports held contributions', async () => {
    const { contributions: _, run_capabilities, ...rest } = publicCorpus;
    const { activityEvents: _since, ...capabilities } = run_capabilities;
    const reports = reportsIn(aStore(held({ ...rest, run_capabilities: capabilities })));

    for (const page of Object.keys(SITE_PAGES) as PagePath[]) {
      expect((await reports.pageFor({ subject: SUBJECT, year: YEAR, page }))?.data, page).toBeDefined();
    }
  });

  it('computes every page of a report stored while reports held collaborators’ profiles, as if it held none', async () => {
    const users = [{ username: 'a-colleague', organization: 'An organisation never shown', avatarUrl: null }];
    const reports = reportsIn(aStore(held({ ...publicCorpus, user_details: { users } })));
    const without = pagesOf(publicCorpus).byPage;

    for (const page of Object.keys(SITE_PAGES) as PagePath[]) {
      const served = await reports.pageFor({ subject: SUBJECT, year: YEAR, page });

      expect(served?.data, page).toEqual((without[page] as { data: unknown }).data);
      expect(JSON.stringify(served?.data), page).not.toContain('An organisation never shown');
    }
  });

  it('serves no stored report carrying private work, naming where and nobody', async () => {
    const carrying = aStore(held(publishedCorpus));
    const failed: unknown = await reportsIn(carrying)
      .pageFor({ subject: SUBJECT, year: YEAR, page: '' })
      .catch((cause) => cause);
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain('issues.privateIssues');
    expect(logged).not.toContain(SUBJECT);
  });
});

describe('the page data of a large report', () => {
  const MIB = 1024 * 1024;

  /** `gitlab-bot`'s 2026 held 31 MB of issues alone. */
  const aReportOf = (bytes: number) => {
    const issues = publicCorpus.issues.publicIssues;
    const each = JSON.stringify(issues).length / issues.length;
    const many = Array.from({ length: Math.ceil(bytes / each) }, (_, at) => issues[at % issues.length]);

    return { ...publicCorpus, issues: { ...publicCorpus.issues, publicIssues: many } };
  };

  it('is kept for every page of a report of 30 MB, and each page is answered out of its own', async () => {
    const report = aReportOf(30 * MIB);
    const pages = pagesOf(report);

    expect(JSON.stringify(report).length).toBeGreaterThanOrEqual(30 * MIB);
    await onOneSchema(async (url) => {
      const store = openStore(url);
      const reports = reportsIn(store);

      try {
        await reports.save(report, YEAR, GATHERED);
        await rowsOf(url, `UPDATE reports SET report = 'not a report'`);
        for (const path of Object.keys(SITE_PAGES)) {
          const served = await reports.pageFor({ subject: SUBJECT, year: YEAR, page: path as PagePath });

          expect(served?.data, path).toEqual((pages.byPage[path] as { data: unknown }).data);
        }
      } finally {
        await store.close();
      }
    });
  }, 60_000);
});

describe('the version page data is kept with', () => {
  it('is what the service computes of a report', () => {
    const computed = pagesOf(publicCorpus).byPage;
    const digest = createHash('sha256').update(JSON.stringify(computed)).digest('base64url').slice(0, 16);

    expect(
      digest,
      'Page data changed, and the service computes a stored page again only where its version moves: set PAGES_VERSION to the digest received.',
    ).toBe(PAGES_VERSION);
  });
});
