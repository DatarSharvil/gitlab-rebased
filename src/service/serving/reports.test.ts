import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { SITE_PAGES } from '~/web/components/sitePages';
import type { PagePath } from '~/web/projections/pageData';
import { failureOf } from '../logging/serviceLog';
import { aStore } from '../testing/memoryStore';
import { GATHERED, onOneSchema, rowsOf } from '../testing/storeDouble';
import { PAGES_VERSION, pageFor, pagesOf, save } from './reports';
import { openStore, type StoredReport } from './store';
import { accountIn } from './viewing';

const SUBJECT = publicCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);

const THE_SUBJECT_ACCOUNT = accountIn(publicCorpus.user_info.id) ?? 0;

const held = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: publicCorpus.user_info.id,
  username: SUBJECT,
  year: YEAR,
  provenance: GATHERED,
  report: publicCorpus,
  ...over,
});

describe('a report saved', () => {
  it('is refused carrying private work, naming where, and nothing is written', async () => {
    const store = aStore();

    await expect(save(store, held({ report: publishedCorpus }))).rejects.toThrow('issues.privateIssues');
    expect(await store.list()).toEqual([]);
  });
});

describe('the page data of a graph saved', () => {
  it('is refused where the graph carries private work, naming where', async () => {
    const graph = { gatheredAt: GATHERED.gatheredAt, graph: publishedCorpus.network_graph };

    await expect(pagesOf(held({ graph }))).rejects.toThrow('network_graph.issues');
  });
});

describe('the report a URL asks for', () => {
  it('logs a stored report that fails its schemas without naming its subject', async () => {
    const wrong = aStore(held({ report: { ...publicCorpus, user_info: ['a-project-path'] } }));
    const failed: unknown = await pageFor({ subject: SUBJECT, year: YEAR, page: '' }, wrong).catch((cause) => cause);
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain(`user_info.json`);
    expect(logged).toContain(YEAR);
    expect(logged).not.toContain(SUBJECT);
    expect(logged).not.toContain(String(THE_SUBJECT_ACCOUNT));
  });

  it('serves no stored report carrying private work, naming where and nobody', async () => {
    const carrying = aStore(held({ report: publishedCorpus }));
    const failed: unknown = await pageFor({ subject: SUBJECT, year: YEAR, page: '' }, carrying).catch((cause) => cause);
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain('issues.privateIssues');
    expect(logged).not.toContain(SUBJECT);
  });
});

describe('the page data of a large report', () => {
  const MIB = 1024 * 1024;

  /** `gitlab-bot`'s 2026 held 31 MB of issues alone. */
  const aReportOf = (bytes: number): StoredReport => {
    const issues = publicCorpus.issues.publicIssues;
    const each = JSON.stringify(issues).length / issues.length;
    const many = Array.from({ length: Math.ceil(bytes / each) }, (_, at) => issues[at % issues.length]);

    return held({ report: { ...publicCorpus, issues: { ...publicCorpus.issues, publicIssues: many } } });
  };

  it('is kept for every page of a report of 30 MB, and each page is answered out of its own', async () => {
    const stored = aReportOf(30 * MIB);
    const pages = await pagesOf(stored);

    expect(JSON.stringify(stored.report).length).toBeGreaterThanOrEqual(30 * MIB);
    await onOneSchema(async (url) => {
      const store = openStore(url);

      try {
        await store.write(stored, pages);
        await rowsOf(url, `UPDATE reports SET report = 'not a report'`);
        for (const { path } of SITE_PAGES) {
          const served = await pageFor({ subject: SUBJECT, year: YEAR, page: path as PagePath }, store);

          expect(served?.data, path).toEqual((pages.byPage[path] as { data: unknown }).data);
        }
      } finally {
        await store.close();
      }
    });
  }, 60_000);
});

describe('the version page data is kept with', () => {
  it('is what the service computes of a report, with a graph and without', async () => {
    const { network_graph: _, ...ungraphed } = publicCorpus;
    const computed = [await pagesOf(held()), await pagesOf(held({ report: ungraphed }))].map(({ byPage }) => byPage);
    const digest = createHash('sha256').update(JSON.stringify(computed)).digest('base64url').slice(0, 16);

    expect(
      digest,
      'Page data changed, and the service computes a stored page again only where its version moves: set PAGES_VERSION to the digest received.',
    ).toBe(PAGES_VERSION);
  });
});
