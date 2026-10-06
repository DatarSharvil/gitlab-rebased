import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { failureOf } from '../logging/serviceLog';
import { aStore } from '../testing/memoryStore';
import { GATHERED } from '../testing/storeDouble';
import { reportFor } from './reports';
import type { StoredReport } from './store';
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

describe('the report a URL asks for', () => {
  it('logs a stored report that fails its schemas without naming its subject', async () => {
    const wrong = aStore(held({ report: { ...publicCorpus, user_info: ['a-project-path'] } }));
    const failed: unknown = await reportFor({ subject: SUBJECT, year: YEAR }, wrong, new Date()).catch(
      (cause) => cause,
    );
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain(`user_info.json`);
    expect(logged).toContain(YEAR);
    expect(logged).not.toContain(SUBJECT);
    expect(logged).not.toContain(String(THE_SUBJECT_ACCOUNT));
  });

  it('serves no stored report carrying private work, naming where and nobody', async () => {
    const carrying = aStore(held({ report: publishedCorpus }));
    const failed: unknown = await reportFor({ subject: SUBJECT, year: YEAR }, carrying, new Date()).catch(
      (cause) => cause,
    );
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain('issues.privateIssues');
    expect(logged).not.toContain(SUBJECT);
  });
});
