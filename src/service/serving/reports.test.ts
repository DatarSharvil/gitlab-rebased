import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import { failureOf } from '../logging/serviceLog';
import { aStore } from '../testing/memoryStore';
import { GATHERED } from '../testing/storeDouble';
import { reportFor } from './reports';
import type { StoredReport } from './store';
import { accountIn } from './viewing';

const SUBJECT = publishedCorpus.user_info.username;
const YEAR = String(CORPUS_YEAR);

/** The account the report is about, as the instance it was gathered from would answer for it. */
const THE_SUBJECT_ACCOUNT = accountIn(publishedCorpus.user_info.id) ?? 0;

const held = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: publishedCorpus.user_info.id,
  username: SUBJECT,
  year: YEAR,
  provenance: GATHERED,
  report: publishedCorpus,
  ...over,
});

describe('the report a URL asks for', () => {
  it('logs a stored report that fails its schemas without naming its subject', async () => {
    const wrong = aStore(held({ report: { ...publishedCorpus, user_info: ['a-project-path'] } }));
    const failed: unknown = await reportFor({ subject: SUBJECT, year: YEAR }, undefined, wrong).catch((cause) => cause);
    const logged = JSON.stringify(failureOf(failed));

    expect(logged).toContain(`user_info.json`);
    expect(logged).toContain(YEAR);
    expect(logged).not.toContain(SUBJECT);
    expect(logged).not.toContain(String(THE_SUBJECT_ACCOUNT));
  });
});
